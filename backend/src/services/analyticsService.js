const User = require('../models/User');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Reservation = require('../models/Reservation');
const metricsService = require('../redis/metricsService');
const { BOOKING_STATUS, PAYMENT_STATUS, RESERVATION_STATUS } = require('../utils/stateMachine');

async function getAdminOverview() {
  const [
    totalUsers,
    totalEvents,
    totalBookings,
    confirmedBookings,
    activeReservations,
    paymentStats,
    inventoryStats,
    liveMetrics,
  ] = await Promise.all([
    User.countDocuments(),
    Event.countDocuments(),
    Booking.countDocuments(),
    Booking.countDocuments({ status: BOOKING_STATUS.CONFIRMED }),
    Reservation.countDocuments({ status: RESERVATION_STATUS.ACTIVE, expiresAt: { $gt: new Date() } }),
    Payment.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' },
        },
      },
    ]),
    Event.aggregate([
      {
        $group: {
          _id: null,
          totalTickets: { $sum: '$totalTickets' },
          ticketsSold: { $sum: '$soldTickets' },
          remainingTickets: { $sum: '$availableTickets' },
          reservedTickets: { $sum: '$reservedTickets' },
        },
      },
    ]),
    metricsService.getSnapshot(),
  ]);

  const payMap = {};
  for (const p of paymentStats) payMap[p._id] = p;
  const inv = inventoryStats[0] || {
    totalTickets: 0,
    ticketsSold: 0,
    remainingTickets: 0,
    reservedTickets: 0,
  };

  return {
    totalUsers,
    totalEvents,
    totalBookings,
    confirmedBookings,
    successfulPayments: payMap[PAYMENT_STATUS.SUCCESS]?.count || 0,
    failedPayments: payMap[PAYMENT_STATUS.FAILED]?.count || 0,
    refundedPayments: payMap[PAYMENT_STATUS.REFUNDED]?.count || 0,
    totalRevenue: Number((payMap[PAYMENT_STATUS.SUCCESS]?.amount || 0).toFixed(2)),
    ticketsSold: inv.ticketsSold,
    remainingTickets: inv.remainingTickets,
    reservedTickets: inv.reservedTickets,
    totalCapacity: inv.totalTickets,
    activeReservations,
    performance: liveMetrics,
  };
}

async function getRevenueAndBookingsTimeseries(days = 14) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await Booking.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: {
          day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          status: '$status',
        },
        count: { $sum: 1 },
        revenue: {
          $sum: { $cond: [{ $eq: ['$status', BOOKING_STATUS.CONFIRMED] }, '$totalAmount', 0] },
        },
        tickets: {
          $sum: { $cond: [{ $eq: ['$status', BOOKING_STATUS.CONFIRMED] }, '$quantity', 0] },
        },
      },
    },
    { $sort: { '_id.day': 1 } },
  ]);

  const byDay = {};
  for (const r of rows) {
    const day = r._id.day;
    if (!byDay[day]) byDay[day] = { date: day, bookings: 0, confirmed: 0, failed: 0, expired: 0, revenue: 0, tickets: 0 };
    byDay[day].bookings += r.count;
    if (r._id.status === BOOKING_STATUS.CONFIRMED) {
      byDay[day].confirmed += r.count;
      byDay[day].revenue += r.revenue;
      byDay[day].tickets += r.tickets;
    } else if (r._id.status === BOOKING_STATUS.EXPIRED) {
      byDay[day].expired += r.count;
    } else if (r._id.status === BOOKING_STATUS.FAILED || r._id.status === BOOKING_STATUS.CANCELLED) {
      byDay[day].failed += r.count;
    }
  }

  return Object.values(byDay);
}

async function getCategoryBreakdown() {
  return Event.aggregate([
    {
      $group: {
        _id: '$category',
        events: { $sum: 1 },
        sold: { $sum: '$soldTickets' },
        available: { $sum: '$availableTickets' },
      },
    },
    { $project: { _id: 0, category: '$_id', events: 1, sold: 1, available: 1 } },
    { $sort: { sold: -1 } },
  ]);
}

async function getOrganizerAnalytics(organizerId) {
  const events = await Event.find({ organizer: organizerId }).sort({ createdAt: -1 });
  const eventIds = events.map((e) => e._id);

  const [bookingStats, revenueByEvent] = await Promise.all([
    Booking.aggregate([
      { $match: { event: { $in: eventIds } } },
      { $group: { _id: '$status', count: { $sum: 1 }, tickets: { $sum: '$quantity' } } },
    ]),
    Booking.aggregate([
      { $match: { event: { $in: eventIds }, status: BOOKING_STATUS.CONFIRMED } },
      {
        $group: {
          _id: '$event',
          revenue: { $sum: '$totalAmount' },
          ticketsSold: { $sum: '$quantity' },
          orders: { $sum: 1 },
        },
      },
    ]),
  ]);

  const revMap = {};
  let totalRevenue = 0;
  for (const r of revenueByEvent) {
    revMap[r._id.toString()] = r;
    totalRevenue += r.revenue;
  }

  const totalTickets = events.reduce((sum, e) => sum + e.totalTickets, 0);
  const ticketsSold = events.reduce((sum, e) => sum + e.soldTickets, 0);
  const remainingTickets = events.reduce((sum, e) => sum + e.availableTickets, 0);

  return {
    summary: {
      totalEvents: events.length,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalTickets,
      ticketsSold,
      remainingTickets,
      sellThroughRate: totalTickets > 0 ? Number(((ticketsSold / totalTickets) * 100).toFixed(1)) : 0,
      bookingsByStatus: bookingStats,
    },
    events: events.map((e) => ({
      ...e.toJSON(),
      revenue: revMap[e._id.toString()]?.revenue || 0,
      orders: revMap[e._id.toString()]?.orders || 0,
    })),
  };
}

module.exports = {
  getAdminOverview,
  getRevenueAndBookingsTimeseries,
  getCategoryBreakdown,
  getOrganizerAnalytics,
};
