const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const eventService = require('../services/eventService');
const inventoryRedis = require('../redis/inventoryService');

const listEvents = asyncHandler(async (req, res) => {
  const includeAll = req.user && (req.user.role === 'admin' || req.user.role === 'organizer') && req.query.includeAll === 'true';
  const result = await eventService.listEvents(req.query, includeAll);
  return sendSuccess(res, 200, 'Events fetched', result.events, result.pagination);
});

const getEvent = asyncHandler(async (req, res) => {
  const event = await eventService.getEventById(req.params.id, true);
  return sendSuccess(res, 200, 'Event details fetched', { event });
});

const getEventAvailability = asyncHandler(async (req, res) => {
  const snapshot = await inventoryRedis.getSnapshot(req.params.id);
  if (snapshot) {
    return sendSuccess(res, 200, 'Live availability', snapshot);
  }
  const event = await eventService.getEventById(req.params.id, false);
  return sendSuccess(res, 200, 'Live availability', {
    totalTickets: event.totalTickets,
    availableTickets: event.availableTickets,
    reservedTickets: event.reservedTickets || 0,
    soldTickets: event.soldTickets || 0,
  });
});

const createEvent = asyncHandler(async (req, res) => {
  const event = await eventService.createEvent(req.body, req.user, req);
  return sendSuccess(res, 201, 'Event created successfully', { event });
});

const updateEvent = asyncHandler(async (req, res) => {
  const event = await eventService.updateEvent(req.params.id, req.body, req.user, req);
  return sendSuccess(res, 200, 'Event updated successfully', { event });
});

const deleteEvent = asyncHandler(async (req, res) => {
  await eventService.deleteEvent(req.params.id, req.user, req);
  return sendSuccess(res, 200, 'Event deleted successfully');
});

const publishEvent = asyncHandler(async (req, res) => {
  const event = await eventService.setEventStatus(req.params.id, 'published', req.user, req);
  return sendSuccess(res, 200, 'Event published', { event });
});

const unpublishEvent = asyncHandler(async (req, res) => {
  const event = await eventService.setEventStatus(req.params.id, 'draft', req.user, req);
  return sendSuccess(res, 200, 'Event unpublished', { event });
});

const getUpcoming = asyncHandler(async (_req, res) => {
  const events = await eventService.getUpcomingEvents(8);
  return sendSuccess(res, 200, 'Upcoming events', events);
});

const getTrending = asyncHandler(async (_req, res) => {
  const events = await eventService.getTrendingEvents(6);
  return sendSuccess(res, 200, 'Trending events', events);
});

const getCities = asyncHandler(async (_req, res) => {
  const cities = await eventService.getCities();
  return sendSuccess(res, 200, 'Cities fetched', cities);
});

const getMyOrganizerEvents = asyncHandler(async (req, res) => {
  const Event = require('../models/Event');
  const events = await Event.find({ organizer: req.user._id }).sort({ createdAt: -1 });
  return sendSuccess(res, 200, 'Organizer events fetched', events);
});

module.exports = {
  listEvents,
  getEvent,
  getEventAvailability,
  createEvent,
  updateEvent,
  deleteEvent,
  publishEvent,
  unpublishEvent,
  getUpcoming,
  getTrending,
  getCities,
  getMyOrganizerEvents,
};
