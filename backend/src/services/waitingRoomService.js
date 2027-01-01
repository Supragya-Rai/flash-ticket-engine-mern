const Event = require('../models/Event');
const QueueEntry = require('../models/QueueEntry');
const queueRedis = require('../redis/queueRedisService');
const { signQueueAdmissionToken, hashToken } = require('../utils/tokens');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { emitQueueAdmission } = require('../sockets/socketServer');
const { createAndEmitNotification } = require('./notificationService');

async function joinWaitingRoom(eventId, userId) {
  const event = await Event.findById(eventId).select('title waitingRoomEnabled waitingRoomCapacity status');
  if (!event) throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');

  const redisStatus = await queueRedis.joinQueue(eventId, userId);

  if (redisStatus.status === 'ADMITTED') {
    const existing = await queueRedis.getStatus(eventId, userId);
    return {
      ...existing,
      eventTitle: event.title,
      waitingRoomEnabled: event.waitingRoomEnabled,
    };
  }

  // Upsert MongoDB audit record
  await QueueEntry.findOneAndUpdate(
    { event: eventId, user: userId, status: { $in: ['WAITING', 'ADMITTED'] } },
    {
      $setOnInsert: {
        event: eventId,
        user: userId,
        joinedAt: new Date(redisStatus.joinedAtMs || Date.now()),
      },
      $set: {
        status: 'WAITING',
        position: redisStatus.position,
      },
    },
    { upsert: true, new: true }
  );

  // If queue isn't full and waiting room is light, trigger immediate admission pass
  const stats = await queueRedis.getQueueStats(eventId);
  if (stats.admitted < (event.waitingRoomCapacity || env.waitingRoom.capacity)) {
    await admitNextBatchForEvent(eventId);
    return getWaitingRoomStatus(eventId, userId);
  }

  return {
    ...redisStatus,
    eventTitle: event.title,
    waitingRoomEnabled: event.waitingRoomEnabled,
    estimatedWaitSeconds: Math.ceil((redisStatus.position / env.waitingRoom.batchSize) * (env.waitingRoom.admissionIntervalMs / 1000)),
  };
}

async function getWaitingRoomStatus(eventId, userId) {
  const status = await queueRedis.getStatus(eventId, userId);
  const event = await Event.findById(eventId).select('title waitingRoomEnabled waitingRoomCapacity');
  return {
    ...status,
    eventTitle: event?.title || '',
    waitingRoomEnabled: Boolean(event?.waitingRoomEnabled),
    estimatedWaitSeconds:
      status.status === 'WAITING' && status.position
        ? Math.ceil((status.position / env.waitingRoom.batchSize) * (env.waitingRoom.admissionIntervalMs / 1000))
        : 0,
  };
}

async function leaveWaitingRoom(eventId, userId) {
  await queueRedis.leaveQueue(eventId, userId);
  await QueueEntry.updateMany(
    { event: eventId, user: userId, status: { $in: ['WAITING', 'ADMITTED'] } },
    { $set: { status: 'LEFT' } }
  );
  return { left: true };
}

async function admitNextBatchForEvent(eventId) {
  const event = await Event.findById(eventId).select('title waitingRoomCapacity');
  const capacity = event?.waitingRoomCapacity || env.waitingRoom.capacity;
  const { admittedUsers, expiresAtMs } = await queueRedis.admitBatch(
    eventId,
    env.waitingRoom.batchSize,
    capacity
  );

  const admittedResults = [];
  for (const userId of admittedUsers) {
    const admissionToken = signQueueAdmissionToken({
      eventId,
      userId,
      expiresInSec: env.waitingRoom.admissionTtlSeconds,
    });
    await queueRedis.storeAdmissionMeta(eventId, userId, admissionToken, expiresAtMs);

    await QueueEntry.updateMany(
      { event: eventId, user: userId, status: 'WAITING' },
      {
        $set: {
          status: 'ADMITTED',
          admittedAt: new Date(),
          expiresAt: new Date(expiresAtMs),
          position: 0,
          admissionTokenHash: hashToken(admissionToken),
        },
      }
    );

    emitQueueAdmission(eventId, userId, {
      admissionToken,
      expiresAtMs,
      eventTitle: event?.title || '',
    });

    await createAndEmitNotification({
      userId,
      type: 'QUEUE_ADMITTED',
      title: "It's your turn to book!",
      message: `You've been admitted from the waiting room for ${event?.title || 'the event'}. Complete your reservation within ${Math.floor(env.waitingRoom.admissionTtlSeconds / 60)} minutes.`,
      metadata: { eventId: eventId.toString(), expiresAtMs },
    });

    admittedResults.push({ userId, expiresAtMs });
  }

  return admittedResults;
}

module.exports = {
  joinWaitingRoom,
  getWaitingRoomStatus,
  leaveWaitingRoom,
  admitNextBatchForEvent,
};
