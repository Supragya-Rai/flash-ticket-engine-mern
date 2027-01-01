const { Worker } = require('bullmq');
const { getBullMQConnection } = require('../config/redis');
const env = require('../config/env');
const logger = require('../config/logger');
const reservationRedis = require('../redis/reservationService');
const queueRedis = require('../redis/queueRedisService');
const metricsService = require('../redis/metricsService');
const { releaseReservationById } = require('../services/bookingEngineService');
const { createAndEmitNotification } = require('../services/notificationService');
const { reconcileInventory } = require('../services/reconciliationService');
const { admitNextBatchForEvent } = require('../services/waitingRoomService');
const { emitAdminMetric } = require('../sockets/socketServer');
const Reservation = require('../models/Reservation');
const { RESERVATION_STATUS } = require('../utils/stateMachine');

let workers = [];
let intervals = [];

function startWorkers() {
  if (!env.enableWorkers) {
    logger.info('Background workers disabled via ENABLE_WORKERS=false');
    return;
  }

  try {
    const connection = getBullMQConnection();

    // 1. Reservation expiration worker (handles delayed per-reservation jobs)
    const expiryWorker = new Worker(
      'reservation-expiry',
      async (job) => {
        const { reservationId } = job.data;
        logger.debug(`Processing reservation expiry job for ${reservationId}`);
        return releaseReservationById(reservationId, 'EXPIRED');
      },
      { connection, concurrency: 10 }
    );
    expiryWorker.on('failed', (job, err) => {
      logger.error('Reservation expiry job failed', { jobId: job?.id, error: err.message });
    });

    // 2. Notification worker
    const notificationWorker = new Worker(
      'notifications',
      async (job) => {
        return createAndEmitNotification(job.data);
      },
      { connection, concurrency: 10 }
    );

    // 3. Reconciliation worker
    const reconWorker = new Worker(
      'reconciliation',
      async () => {
        return reconcileInventory();
      },
      { connection, concurrency: 1 }
    );

    // 4. Waiting room admission worker
    const waitingWorker = new Worker(
      'waiting-room',
      async (job) => {
        return admitNextBatchForEvent(job.data.eventId);
      },
      { connection, concurrency: 5 }
    );

    workers = [expiryWorker, notificationWorker, reconWorker, waitingWorker];
    logger.info('BullMQ workers started (reservation-expiry, notifications, reconciliation, waiting-room)');
  } catch (err) {
    logger.warn('BullMQ workers failed to start', { error: err.message });
  }

  // Sweep Redis sorted set + MongoDB fallback for expired reservations (handles restarts/missed jobs)
  const expirySweepTimer = setInterval(async () => {
    try {
      const expiredIds = await reservationRedis.getExpiredReservationIds(Date.now(), 50);
      for (const id of expiredIds) {
        await releaseReservationById(id, 'EXPIRED');
      }
      // DB safety net
      const dbExpired = await Reservation.find({
        status: RESERVATION_STATUS.ACTIVE,
        expiresAt: { $lte: new Date() },
      })
        .select('reservationId')
        .limit(50);
      for (const r of dbExpired) {
        await releaseReservationById(r.reservationId, 'EXPIRED');
      }
    } catch (_err) {
      // Redis/Mongo may be momentarily reconnecting
    }
  }, env.reservation.expirySweepMs);

  // Periodic waiting room batch admission
  const waitingRoomTimer = setInterval(async () => {
    if (!env.waitingRoom.enabled) return;
    try {
      const eventIds = await queueRedis.getActiveEventIds();
      for (const eventId of eventIds) {
        await admitNextBatchForEvent(eventId);
      }
    } catch (_err) {
      // ignore transient errors
    }
  }, env.waitingRoom.admissionIntervalMs);

  // Periodic inventory reconciliation
  const reconTimer = setInterval(async () => {
    try {
      await reconcileInventory();
    } catch (_err) {
      // ignore transient errors
    }
  }, env.reservation.reconciliationIntervalMs);

  // Live admin metrics broadcast every 3s
  const metricsTimer = setInterval(async () => {
    try {
      const snap = await metricsService.getSnapshot();
      emitAdminMetric(snap);
    } catch (_err) {
      // ignore
    }
  }, 3000);

  intervals = [expirySweepTimer, waitingRoomTimer, reconTimer, metricsTimer];
}

async function stopWorkers() {
  for (const t of intervals) clearInterval(t);
  intervals = [];
  await Promise.allSettled(workers.map((w) => w.close()));
  workers = [];
}

module.exports = { startWorkers, stopWorkers };
