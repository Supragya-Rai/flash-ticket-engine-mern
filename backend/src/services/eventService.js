const Event = require('../models/Event');
const inventoryRedis = require('../redis/inventoryService');
const cacheRedis = require('../redis/cacheService');
const keys = require('../redis/keys');
const ApiError = require('../utils/ApiError');
const { recordAudit } = require('./auditService');

async function createEvent(data, user, req = null) {
  const event = await Event.create({
    ...data,
    poster: data.poster || undefined,
    eventDate: new Date(data.eventDate),
    flashSaleStart: new Date(data.flashSaleStart),
    flashSaleEnd: new Date(data.flashSaleEnd),
    availableTickets: data.totalTickets,
    reservedTickets: 0,
    soldTickets: 0,
    organizer: user._id,
  });

  try {
    await inventoryRedis.initializeInventory(event._id, {
      totalTickets: event.totalTickets,
      availableTickets: event.availableTickets,
      reservedTickets: 0,
      soldTickets: 0,
    });
    await cacheRedis.invalidateEventCaches(event._id);
  } catch (_err) {
    // Will lazy-init on first reservation if Redis was briefly unavailable
  }

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'EVENT_CREATED',
    resourceType: 'Event',
    resourceId: event._id,
    req,
    details: { title: event.title, totalTickets: event.totalTickets },
  });

  return event;
}

async function listEvents(query, includeAllStatuses = false) {
  const cacheKey = keys.cacheEventList(cacheRedis.hashQuery({ query, includeAllStatuses }));
  const cached = await cacheRedis.get(cacheKey);
  if (cached) return cached;

  const filter = {};
  if (!includeAllStatuses) {
    filter.status = query.status ? query.status : { $in: ['published', 'sold_out'] };
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    filter.$text = { $search: query.search };
  }
  if (query.category && query.category !== 'All') {
    filter.category = query.category;
  }
  if (query.city && query.city !== 'All') {
    filter.city = new RegExp(`^${query.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.ticketPrice = {};
    if (query.minPrice !== undefined) filter.ticketPrice.$gte = query.minPrice;
    if (query.maxPrice !== undefined) filter.ticketPrice.$lte = query.maxPrice;
  }
  if (query.dateFrom || query.dateTo) {
    filter.eventDate = {};
    if (query.dateFrom) filter.eventDate.$gte = new Date(query.dateFrom);
    if (query.dateTo) filter.eventDate.$lte = new Date(query.dateTo);
  }

  const sortMap = {
    date_asc: { eventDate: 1 },
    date_desc: { eventDate: -1 },
    price_asc: { ticketPrice: 1 },
    price_desc: { ticketPrice: -1 },
    trending: { isTrending: -1, soldTickets: -1, views: -1 },
    newest: { createdAt: -1 },
  };
  const sort = sortMap[query.sort] || sortMap.date_asc;
  const page = query.page || 1;
  const limit = query.limit || 12;
  const skip = (page - 1) * limit;

  const [events, total] = await Promise.all([
    Event.find(filter).populate('organizer', 'name email').sort(sort).skip(skip).limit(limit),
    Event.countDocuments(filter),
  ]);

  const result = {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };

  await cacheRedis.set(cacheKey, result, 30);
  return result;
}

async function getEventById(eventId, incrementViews = false) {
  const cacheKey = keys.cacheEvent(eventId.toString());
  let eventData = await cacheRedis.get(cacheKey);

  if (!eventData) {
    const event = await Event.findById(eventId).populate('organizer', 'name email');
    if (!event) throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');
    eventData = event.toJSON();
    await cacheRedis.set(cacheKey, eventData, 20);
  }

  // Always overlay real-time inventory from Redis if available
  try {
    const snapshot = await inventoryRedis.getSnapshot(eventId);
    if (snapshot) {
      eventData.availableTickets = snapshot.availableTickets;
      eventData.reservedTickets = snapshot.reservedTickets;
      eventData.soldTickets = snapshot.soldTickets;
      eventData.totalTickets = snapshot.totalTickets;
    }
  } catch (_err) {
    // Fallback to DB snapshot
  }

  if (incrementViews) {
    Event.updateOne({ _id: eventId }, { $inc: { views: 1 } }).catch(() => {});
  }

  return eventData;
}

async function updateEvent(eventId, data, user, req = null) {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');

  const isOwner = event.organizer.toString() === user._id.toString();
  if (user.role !== 'admin' && !isOwner) {
    throw ApiError.forbidden('You do not have permission to edit this event');
  }

  const oldTotal = event.totalTickets;
  Object.assign(event, data);
  if (data.eventDate) event.eventDate = new Date(data.eventDate);
  if (data.flashSaleStart) event.flashSaleStart = new Date(data.flashSaleStart);
  if (data.flashSaleEnd) event.flashSaleEnd = new Date(data.flashSaleEnd);

  if (data.totalTickets !== undefined && data.totalTickets !== oldTotal) {
    const committed = event.soldTickets + event.reservedTickets;
    if (data.totalTickets < committed) {
      throw ApiError.badRequest(
        `Cannot reduce total tickets below committed count (${committed})`,
        'INVALID_CAPACITY'
      );
    }
    event.availableTickets = data.totalTickets - committed;
  }

  await event.save();

  try {
    await inventoryRedis.initializeInventory(event._id, {
      totalTickets: event.totalTickets,
      availableTickets: event.availableTickets,
      reservedTickets: event.reservedTickets,
      soldTickets: event.soldTickets,
    });
    await cacheRedis.invalidateEventCaches(event._id);
  } catch (_err) {
    // ignore
  }

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'EVENT_UPDATED',
    resourceType: 'Event',
    resourceId: event._id,
    req,
    details: { updatedFields: Object.keys(data) },
  });

  return event;
}

async function deleteEvent(eventId, user, req = null) {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');

  const isOwner = event.organizer.toString() === user._id.toString();
  if (user.role !== 'admin' && !isOwner) {
    throw ApiError.forbidden('You do not have permission to delete this event');
  }

  if (event.soldTickets > 0 && user.role !== 'admin') {
    throw ApiError.conflict(
      'Cannot delete an event with confirmed ticket sales. Cancel or suspend it instead.',
      'EVENT_HAS_SALES'
    );
  }

  await event.deleteOne();
  try {
    await inventoryRedis.deleteEventInventory(eventId);
    await cacheRedis.invalidateEventCaches(eventId);
  } catch (_err) {
    // ignore
  }

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'EVENT_DELETED',
    resourceType: 'Event',
    resourceId: eventId,
    req,
  });
}

async function setEventStatus(eventId, status, user, req = null) {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');

  const isOwner = event.organizer.toString() === user._id.toString();
  if (user.role !== 'admin' && !isOwner) {
    throw ApiError.forbidden('Not authorized to change event status');
  }

  event.status = status;
  await event.save();
  await cacheRedis.invalidateEventCaches(event._id);

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: `EVENT_STATUS_${status.toUpperCase()}`,
    resourceType: 'Event',
    resourceId: event._id,
    req,
  });

  return event;
}

async function getUpcomingEvents(limit = 8) {
  return Event.find({
    status: { $in: ['published', 'sold_out'] },
    eventDate: { $gte: new Date() },
  })
    .sort({ eventDate: 1 })
    .limit(limit)
    .populate('organizer', 'name');
}

async function getTrendingEvents(limit = 6) {
  return Event.find({
    status: { $in: ['published', 'sold_out'] },
  })
    .sort({ isTrending: -1, soldTickets: -1, views: -1 })
    .limit(limit)
    .populate('organizer', 'name');
}

async function getCities() {
  return Event.distinct('city', { status: { $in: ['published', 'sold_out'] } });
}

module.exports = {
  createEvent,
  listEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  setEventStatus,
  getUpcomingEvents,
  getTrendingEvents,
  getCities,
};
