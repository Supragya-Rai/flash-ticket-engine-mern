const { Queue } = require('bullmq');
const { getBullMQConnection } = require('../config/redis');
const env = require('../config/env');
const logger = require('../config/logger');

let queues = null;

function initQueues() {
  if (queues) return queues;
  try {
    const connection = getBullMQConnection();
    const defaultJobOptions = {
      removeOnComplete: 100,
      removeOnFail: 200,
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
    };

    queues = {
      reservationExpiry: new Queue('reservation-expiry', { connection, defaultJobOptions }),
      notifications: new Queue('notifications', { connection, defaultJobOptions }),
      reconciliation: new Queue('reconciliation', { connection, defaultJobOptions }),
      waitingRoom: new Queue('waiting-room', { connection, defaultJobOptions }),
    };
    logger.info('BullMQ queues initialized');
  } catch (err) {
    logger.warn('Could not initialize BullMQ queues', { error: err.message });
    queues = null;
  }
  return queues;
}

function getQueues() {
  return queues;
}

async function scheduleReservationExpiry(reservationId, delayMs = env.reservation.ttlSeconds * 1000) {
  const q = queues?.reservationExpiry;
  if (!q) return false;
  try {
    await q.add(
      'expire-reservation',
      { reservationId },
      {
        jobId: `expire-${reservationId}`,
        delay: Math.max(0, delayMs),
      }
    );
    return true;
  } catch (err) {
    logger.warn('Failed to enqueue reservation expiry job', { reservationId, error: err.message });
    return false;
  }
}

async function cancelReservationExpiryJob(reservationId) {
  const q = queues?.reservationExpiry;
  if (!q) return;
  try {
    const job = await q.getJob(`expire-${reservationId}`);
    if (job) await job.remove();
  } catch (_err) {
    // Job may already be executing or removed
  }
}

async function enqueueNotification(payload) {
  const q = queues?.notifications;
  if (!q) return false;
  try {
    await q.add('send-notification', payload);
    return true;
  } catch (err) {
    logger.warn('Failed to enqueue notification', { error: err.message });
    return false;
  }
}

async function closeQueues() {
  if (!queues) return;
  await Promise.allSettled(Object.values(queues).map((q) => q.close()));
  queues = null;
}

module.exports = {
  initQueues,
  getQueues,
  scheduleReservationExpiry,
  cancelReservationExpiryJob,
  enqueueNotification,
  closeQueues,
};
