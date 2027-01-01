const Event = require('../models/Event');
const queueRedisService = require('../redis/queueRedisService');
const { verifyQueueAdmissionToken } = require('../utils/tokens');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

/**
 * Prevents users from bypassing the virtual waiting room on high-demand events.
 */
async function enforceWaitingRoom(req, _res, next) {
  try {
    if (!env.waitingRoom.enabled) return next();
    const eventId = req.body.eventId || req.params.eventId;
    if (!eventId) return next();

    const event = await Event.findById(eventId).select('waitingRoomEnabled waitingRoomCapacity');
    if (!event || !event.waitingRoomEnabled) return next();

    // Admins bypass waiting room for operational tests
    if (req.user && req.user.role === 'admin') return next();

    const token = req.headers['x-queue-token'] || req.body.queueAdmissionToken;
    if (!token) {
      throw ApiError.forbidden(
        'Waiting room admission token required for this flash sale. Please join the queue first.',
        'QUEUE_TOKEN_REQUIRED'
      );
    }

    let decoded;
    try {
      decoded = verifyQueueAdmissionToken(token);
    } catch (_err) {
      throw ApiError.forbidden(
        'Your waiting room admission token is invalid or expired. Please rejoin the queue.',
        'QUEUE_TOKEN_INVALID'
      );
    }

    if (decoded.sub !== req.user._id.toString() || decoded.eventId !== eventId.toString()) {
      throw ApiError.forbidden('Admission token does not match this user or event.', 'QUEUE_TOKEN_MISMATCH');
    }

    const stillAdmitted = await queueRedisService.isAdmitted(eventId, req.user._id);
    if (!stillAdmitted) {
      throw ApiError.forbidden('Your queue admission window has expired. Please rejoin the queue.', 'QUEUE_ADMISSION_EXPIRED');
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { enforceWaitingRoom };
