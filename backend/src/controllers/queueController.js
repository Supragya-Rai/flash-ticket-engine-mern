const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const waitingRoomService = require('../services/waitingRoomService');
const queueRedis = require('../redis/queueRedisService');

const joinQueue = asyncHandler(async (req, res) => {
  const status = await waitingRoomService.joinWaitingRoom(req.params.eventId, req.user._id);
  return sendSuccess(res, 200, status.status === 'ADMITTED' ? 'Admitted to booking' : 'Joined waiting room', status);
});

const getQueueStatus = asyncHandler(async (req, res) => {
  const status = await waitingRoomService.getWaitingRoomStatus(req.params.eventId, req.user._id);
  return sendSuccess(res, 200, 'Queue status', status);
});

const leaveQueue = asyncHandler(async (req, res) => {
  const result = await waitingRoomService.leaveWaitingRoom(req.params.eventId, req.user._id);
  return sendSuccess(res, 200, 'Left waiting room', result);
});

const getQueueStats = asyncHandler(async (req, res) => {
  const stats = await queueRedis.getQueueStats(req.params.eventId);
  return sendSuccess(res, 200, 'Queue stats', stats);
});

const triggerAdmission = asyncHandler(async (req, res) => {
  const admitted = await waitingRoomService.admitNextBatchForEvent(req.params.eventId);
  return sendSuccess(res, 200, `Admitted ${admitted.length} user(s)`, { admitted });
});

module.exports = { joinQueue, getQueueStatus, leaveQueue, getQueueStats, triggerAdmission };
