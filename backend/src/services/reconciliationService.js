const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Reservation = require('../models/Reservation');
const inventoryRedis = require('../redis/inventoryService');
const { BOOKING_STATUS, RESERVATION_STATUS } = require('../utils/stateMachine');
const logger = require('../config/logger');

/**
 * Reconciles MongoDB durable records against Redis fast inventory counters.
 * Detects and fixes any drift caused by crashes, network partitions, or partial failures.
 */
async function reconcileInventory() {
  const events = await Event.find({ status: { $in: ['published', 'sold_out'] } });
  const report = [];

  for (const event of events) {
    const [soldAgg, activeResAgg] = await Promise.all([
      Booking.aggregate([
        { $match: { event: event._id, status: BOOKING_STATUS.CONFIRMED } },
        { $group: { _id: null, qty: { $sum: '$quantity' } } },
      ]),
      Reservation.aggregate([
        {
          $match: {
            event: event._id,
            status: RESERVATION_STATUS.ACTIVE,
            expiresAt: { $gt: new Date() },
          },
        },
        { $group: { _id: null, qty: { $sum: '$quantity' } } },
      ]),
    ]);

    const actualSold = soldAgg[0]?.qty || 0;
    const actualReserved = activeResAgg[0]?.qty || 0;
    const actualAvailable = Math.max(0, event.totalTickets - actualSold - actualReserved);

    const redisSnap = await inventoryRedis.getSnapshot(event._id);
    const hasDrift =
      !redisSnap ||
      redisSnap.availableTickets !== actualAvailable ||
      redisSnap.reservedTickets !== actualReserved ||
      redisSnap.soldTickets !== actualSold ||
      event.availableTickets !== actualAvailable;

    if (hasDrift) {
      logger.warn('Inventory drift detected; reconciling from MongoDB source of truth', {
        eventId: event._id.toString(),
        redisSnap,
        expected: { actualAvailable, actualReserved, actualSold },
      });

      await inventoryRedis.initializeInventory(event._id, {
        totalTickets: event.totalTickets,
        availableTickets: actualAvailable,
        reservedTickets: actualReserved,
        soldTickets: actualSold,
      });

      event.availableTickets = actualAvailable;
      event.reservedTickets = actualReserved;
      event.soldTickets = actualSold;
      if (actualAvailable === 0 && event.status === 'published') event.status = 'sold_out';
      if (actualAvailable > 0 && event.status === 'sold_out') event.status = 'published';
      await event.save();

      report.push({
        eventId: event._id.toString(),
        title: event.title,
        reconciled: true,
        before: redisSnap,
        after: { actualAvailable, actualReserved, actualSold },
      });
    }
  }

  return { checkedEvents: events.length, reconciledCount: report.length, details: report };
}

module.exports = { reconcileInventory };
