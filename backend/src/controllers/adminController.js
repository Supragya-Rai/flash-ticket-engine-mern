const User = require('../models/User');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const AuditLog = require('../models/AuditLog');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const ApiError = require('../utils/ApiError');
const analyticsService = require('../services/analyticsService');
const { reconcileInventory } = require('../services/reconciliationService');
const { recordAudit } = require('../services/auditService');
const cacheRedis = require('../redis/cacheService');
const metricsService = require('../redis/metricsService');

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const regex = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
  return sendSuccess(res, 200, 'Users fetched', users);
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) {
    throw ApiError.badRequest('Status must be active or suspended');
  }
  if (req.params.id === req.user._id.toString() && status === 'suspended') {
    throw ApiError.badRequest('You cannot suspend your own admin account');
  }
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true });
  if (!user) throw ApiError.notFound('User not found');

  await recordAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    action: `USER_${status.toUpperCase()}`,
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  return sendSuccess(res, 200, `User ${status}`, { user });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!['customer', 'organizer', 'admin'].includes(role)) {
    throw ApiError.badRequest('Invalid role');
  }
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { role } }, { new: true });
  if (!user) throw ApiError.notFound('User not found');
  return sendSuccess(res, 200, 'User role updated', { user });
});

const listAllEvents = asyncHandler(async (_req, res) => {
  const events = await Event.find().populate('organizer', 'name email').sort({ createdAt: -1 });
  return sendSuccess(res, 200, 'All events fetched', events);
});

const suspendEvent = asyncHandler(async (req, res) => {
  const { status = 'suspended' } = req.body;
  const event = await Event.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true });
  if (!event) throw ApiError.notFound('Event not found');
  await cacheRedis.invalidateEventCaches(event._id);
  await recordAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    action: `EVENT_${status.toUpperCase()}`,
    resourceType: 'Event',
    resourceId: event._id,
    req,
  });
  return sendSuccess(res, 200, `Event marked ${status}`, { event });
});

const listAllBookings = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.eventId) filter.event = req.query.eventId;
  const bookings = await Booking.find(filter)
    .populate('user', 'name email')
    .populate('event', 'title venue city eventDate')
    .sort({ createdAt: -1 })
    .limit(100);
  return sendSuccess(res, 200, 'All bookings fetched', bookings);
});

const listAllPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const payments = await Payment.find(filter)
    .populate('user', 'name email')
    .populate('event', 'title')
    .populate('booking', 'bookingCode status')
    .sort({ createdAt: -1 })
    .limit(100);
  return sendSuccess(res, 200, 'All payments fetched', payments);
});

const listAuditLogs = asyncHandler(async (_req, res) => {
  const logs = await AuditLog.find().populate('actor', 'name email role').sort({ createdAt: -1 }).limit(100);
  return sendSuccess(res, 200, 'Audit logs fetched', logs);
});

const runReconciliation = asyncHandler(async (req, res) => {
  const report = await reconcileInventory();
  await recordAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'INVENTORY_RECONCILIATION_RUN',
    resourceType: 'System',
    req,
    details: { reconciledCount: report.reconciledCount },
  });
  return sendSuccess(res, 200, 'Reconciliation complete', report);
});

// Analytics handlers
const getAdminOverview = asyncHandler(async (_req, res) => {
  const overview = await analyticsService.getAdminOverview();
  return sendSuccess(res, 200, 'Platform overview', overview);
});

const getTimeseries = asyncHandler(async (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 14));
  const data = await analyticsService.getRevenueAndBookingsTimeseries(days);
  return sendSuccess(res, 200, 'Timeseries data', data);
});

const getCategories = asyncHandler(async (_req, res) => {
  const data = await analyticsService.getCategoryBreakdown();
  return sendSuccess(res, 200, 'Category breakdown', data);
});

const getOrganizerDashboard = asyncHandler(async (req, res) => {
  const data = await analyticsService.getOrganizerAnalytics(req.user._id);
  return sendSuccess(res, 200, 'Organizer analytics', data);
});

const getEngineMetrics = asyncHandler(async (_req, res) => {
  const snapshot = await metricsService.getSnapshot();
  return sendSuccess(res, 200, 'Engine performance metrics', snapshot);
});

module.exports = {
  listUsers,
  updateUserStatus,
  updateUserRole,
  listAllEvents,
  suspendEvent,
  listAllBookings,
  listAllPayments,
  listAuditLogs,
  runReconciliation,
  getAdminOverview,
  getTimeseries,
  getCategories,
  getOrganizerDashboard,
  getEngineMetrics,
};
