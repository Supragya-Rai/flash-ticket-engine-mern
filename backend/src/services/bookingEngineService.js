const { v4: uuidv4 } = require('uuid');
const Event = require('../models/Event');
const Reservation = require('../models/Reservation');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const { withTransaction } = require('../config/db');
const env = require('../config/env');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');
const {
  BOOKING_STATUS,
  PAYMENT_STATUS,
  RESERVATION_STATUS,
  getPreviousStatusesFor,
} = require('../utils/stateMachine');
const inventoryRedis = require('../redis/inventoryService');
const reservationRedis = require('../redis/reservationService');
const cacheRedis = require('../redis/cacheService');
const keys = require('../redis/keys');
const metricsService = require('../redis/metricsService');
const { scheduleReservationExpiry, cancelReservationExpiryJob, enqueueNotification } = require('../queues/queueManager');
const { emitInventoryUpdate, emitUserNotification } = require('../sockets/socketServer');
const { createAndEmitNotification } = require('./notificationService');
const { recordAudit } = require('./auditService');

/**
 * Validates whether the event is currently open for flash-sale ticket reservations.
 */
function assertFlashSaleActive(event) {
  if (event.status === 'suspended' || event.status === 'cancelled' || event.status === 'draft') {
    throw ApiError.badRequest('This event is not currently open for bookings', 'EVENT_NOT_OPEN');
  }
  const now = Date.now();
  const start = new Date(event.flashSaleStart).getTime();
  const end = new Date(event.flashSaleEnd).getTime();
  if (now < start) {
    throw ApiError.badRequest(
      `Flash sale has not started yet. Starts at ${new Date(start).toISOString()}`,
      'FLASH_SALE_NOT_STARTED',
      { flashSaleStart: event.flashSaleStart }
    );
  }
  if (now > end) {
    throw ApiError.badRequest('Flash sale has ended for this event', 'FLASH_SALE_ENDED');
  }
}

/**
 * Core atomic reservation + pending booking creation flow.
 * Guarantees zero overselling even under thousands of concurrent requests.
 */
async function createAtomicReservationAndBooking({ user, eventId, quantity, idempotencyKey, req = null }) {
  const idemKey = idempotencyKey || `${user._id}:${eventId}:${uuidv4()}`;

  // Fast idempotency check in MongoDB first (handles duplicate retries after Redis TTL)
  const existingBooking = await Booking.findOne({ idempotencyKey: idemKey })
    .populate('event', 'title venue city eventDate poster category ticketPrice')
    .populate('reservation');
  if (existingBooking) {
    return {
      duplicate: true,
      booking: existingBooking,
      reservation: existingBooking.reservation,
    };
  }

  const event = await Event.findById(eventId);
  if (!event) {
    metricsService.recordBookingAttempt('failure');
    throw ApiError.notFound('Event not found', 'EVENT_NOT_FOUND');
  }

  assertFlashSaleActive(event);

  if (quantity < 1 || quantity > event.maxTicketsPerUser) {
    metricsService.recordBookingAttempt('failure');
    throw ApiError.badRequest(
      `You can book between 1 and ${event.maxTicketsPerUser} tickets per order`,
      'INVALID_QUANTITY'
    );
  }

  // Ensure Redis inventory counters exist before executing the Lua script
  await inventoryRedis.ensureInitialized(event);

  const reservationId = `res_${uuidv4().replace(/-/g, '')}`;
  const ttlSeconds = env.reservation.ttlSeconds;

  // Step 1: Execute atomic Redis Lua reservation script
  const luaResult = await reservationRedis.reserveAtomic({
    eventId: event._id,
    userId: user._id,
    reservationId,
    quantity,
    maxPerUser: event.maxTicketsPerUser,
    idempotencyKey: idemKey,
    ttlSeconds,
  });

  if (luaResult.status === 'DUPLICATE') {
    const cachedResId = luaResult.cachedResult?.reservationId;
    const booking = cachedResId
      ? await Booking.findOne({ reservationId: cachedResId }).populate('event').populate('reservation')
      : await Booking.findOne({ idempotencyKey: idemKey }).populate('event').populate('reservation');
    if (booking) {
      return { duplicate: true, booking, reservation: booking.reservation };
    }
    throw ApiError.conflict('Duplicate reservation request already processed', 'DUPLICATE_REQUEST');
  }

  if (luaResult.status !== 'OK') {
    metricsService.recordBookingAttempt('failure');
    if (luaResult.status === 'SOLD_OUT') {
      throw ApiError.conflict('Tickets are sold out for this event', 'SOLD_OUT', { available: 0 });
    }
    if (luaResult.status === 'INSUFFICIENT_INVENTORY') {
      throw ApiError.conflict(
        `Only ${luaResult.available} ticket(s) remaining`,
        'INSUFFICIENT_INVENTORY',
        { available: luaResult.available }
      );
    }
    if (luaResult.status === 'USER_LIMIT_EXCEEDED') {
      throw ApiError.conflict(
        `Maximum ${luaResult.maxPerUser} tickets allowed per user (you currently hold/booked ${luaResult.currentUserCount})`,
        'USER_LIMIT_EXCEEDED',
        {
          currentUserCount: luaResult.currentUserCount,
          maxPerUser: luaResult.maxPerUser,
        }
      );
    }
    throw ApiError.badRequest(`Reservation failed: ${luaResult.status}`, luaResult.status);
  }

  const expiresAt = new Date(luaResult.expiresAtMs);
  const totalAmount = Number((event.ticketPrice * quantity).toFixed(2));

  // Step 2: Persist Reservation + Pending Booking in MongoDB.
  // If MongoDB fails, execute COMPENSATING Redis release so inventory is never leaked!
  let booking;
  let reservation;
  try {
    const persisted = await withTransaction(async (session) => {
      const opts = session ? { session } : {};
      const [createdRes] = await Reservation.create(
        [
          {
            reservationId,
            user: user._id,
            event: event._id,
            quantity,
            unitPrice: event.ticketPrice,
            totalAmount,
            idempotencyKey: idemKey,
            status: RESERVATION_STATUS.ACTIVE,
            expiresAt,
          },
        ],
        opts
      );

      const [createdBooking] = await Booking.create(
        [
          {
            user: user._id,
            event: event._id,
            reservation: createdRes._id,
            reservationId,
            idempotencyKey: idemKey,
            quantity,
            unitPrice: event.ticketPrice,
            totalAmount,
            currency: event.currency || 'INR',
            status: BOOKING_STATUS.PENDING,
            paymentStatus: PAYMENT_STATUS.PENDING,
            expiresAt,
            stateHistory: [
              { from: null, to: BOOKING_STATUS.PENDING, reason: 'Atomic Redis reservation acquired' },
            ],
          },
        ],
        opts
      );

      createdRes.booking = createdBooking._id;
      await createdRes.save(opts);

      // Update MongoDB mirrored inventory counts atomically
      const updatedEvent = await Event.findOneAndUpdate(
        { _id: event._id, availableTickets: { $gte: quantity } },
        {
          $inc: { availableTickets: -quantity, reservedTickets: quantity },
          ...(luaResult.available <= 0 ? { $set: { status: 'sold_out' } } : {}),
        },
        { new: true, ...opts }
      );

      if (!updatedEvent) {
        // Sync DB drift cautiously instead of failing if Redis was authoritative
        logger.warn('MongoDB availableTickets diverged during reservation mirror', {
          eventId: event._id.toString(),
          redisAvailable: luaResult.available,
        });
      }

      return { booking: createdBooking, reservation: createdRes };
    });

    booking = persisted.booking;
    reservation = persisted.reservation;
  } catch (dbErr) {
    // COMPENSATING ACTION: Immediately release the Redis reservation
    logger.error('MongoDB write failed after Redis reservation; executing compensating release', {
      reservationId,
      eventId: event._id.toString(),
      error: dbErr.message,
    });
    await reservationRedis
      .releaseAtomic({
        eventId: event._id,
        userId: user._id,
        reservationId,
        fallbackQty: quantity,
        reason: 'RELEASED',
      })
      .catch((compErr) => {
        logger.error('CRITICAL: Compensating Redis release failed', {
          reservationId,
          error: compErr.message,
        });
      });
    metricsService.recordBookingAttempt('failure');
    throw dbErr;
  }

  // Step 3: Schedule BullMQ expiration job + invalidate cache + broadcast live availability
  await scheduleReservationExpiry(reservationId, ttlSeconds * 1000);
  await cacheRedis.del(keys.cacheEvent(event._id.toString()));

  const snapshot = await inventoryRedis.getSnapshot(event._id);
  emitInventoryUpdate(event._id, snapshot || {
    totalTickets: event.totalTickets,
    availableTickets: luaResult.available,
    reservedTickets: luaResult.reserved,
    soldTickets: event.soldTickets,
  });

  await enqueueNotification({
    userId: user._id.toString(),
    type: 'RESERVATION_CREATED',
    title: 'Tickets Reserved (5-min hold)',
    message: `You reserved ${quantity} ticket(s) for ${event.title}. Complete payment before it expires.`,
    metadata: { bookingId: booking._id.toString(), reservationId, expiresAt },
  });

  metricsService.recordBookingAttempt('success');

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'RESERVATION_CREATED',
    resourceType: 'Reservation',
    resourceId: reservationId,
    req,
    details: { eventId: event._id.toString(), quantity, totalAmount },
  });

  const populatedBooking = await Booking.findById(booking._id)
    .populate('event', 'title venue city eventDate poster category ticketPrice currency maxTicketsPerUser')
    .populate('reservation');

  return {
    duplicate: false,
    booking: populatedBooking,
    reservation,
    inventory: snapshot,
  };
}

/**
 * Atomically confirms a booking after backend-verified payment success.
 * Prevents double confirmation via conditional state transitions & Lua confirmation.
 */
async function confirmBooking({ bookingId, paymentId = null, reason = 'Payment verified' }) {
  const allowedPrev = getPreviousStatusesFor(BOOKING_STATUS.CONFIRMED);

  const existing = await Booking.findById(bookingId);
  if (!existing) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');

  // Idempotent return if already confirmed
  if (existing.status === BOOKING_STATUS.CONFIRMED) {
    return { alreadyConfirmed: true, booking: existing };
  }

  if (!allowedPrev.includes(existing.status)) {
    throw ApiError.conflict(
      `Booking cannot be confirmed from state ${existing.status}`,
      'INVALID_BOOKING_STATE'
    );
  }

  // Confirm in Redis first so expiry worker cannot race and release it
  const luaConfirm = await reservationRedis.confirmAtomic({
    eventId: existing.event,
    reservationId: existing.reservationId,
    fallbackQty: existing.quantity,
  });

  if (luaConfirm.status === 'RESERVATION_NOT_ACTIVE') {
    throw ApiError.conflict(
      `Reservation is no longer active (${luaConfirm.currentStatus}). Payment will require refund review.`,
      'RESERVATION_EXPIRED'
    );
  }

  const now = new Date();
  let confirmedBooking;

  await withTransaction(async (session) => {
    const opts = session ? { session } : {};
    confirmedBooking = await Booking.findOneAndUpdate(
      { _id: bookingId, status: { $in: allowedPrev } },
      {
        $set: {
          status: BOOKING_STATUS.CONFIRMED,
          paymentStatus: PAYMENT_STATUS.SUCCESS,
          confirmedAt: now,
          ...(paymentId ? { payment: paymentId } : {}),
        },
        $push: {
          stateHistory: {
            from: existing.status,
            to: BOOKING_STATUS.CONFIRMED,
            reason,
            at: now,
          },
        },
      },
      { new: true, ...opts }
    );

    if (!confirmedBooking) {
      throw ApiError.conflict('Booking state changed concurrently', 'CONCURRENT_STATE_CHANGE');
    }

    await Reservation.updateOne(
      { reservationId: existing.reservationId },
      { $set: { status: RESERVATION_STATUS.CONFIRMED, confirmedAt: now } },
      opts
    );

    await Event.updateOne(
      { _id: existing.event },
      {
        $inc: {
          reservedTickets: -existing.quantity,
          soldTickets: existing.quantity,
        },
      },
      opts
    );
  });

  await cancelReservationExpiryJob(existing.reservationId);
  await cacheRedis.invalidateEventCaches(existing.event);

  const snapshot = await inventoryRedis.getSnapshot(existing.event);
  if (snapshot) {
    emitInventoryUpdate(existing.event, snapshot);
    if (snapshot.availableTickets <= 0) {
      await Event.updateOne({ _id: existing.event }, { $set: { status: 'sold_out' } });
    }
  }

  const populated = await Booking.findById(confirmedBooking._id)
    .populate('event', 'title venue city eventDate poster category')
    .populate('user', 'name email');

  emitUserNotification(existing.user, 'booking:confirmed', {
    bookingId: confirmedBooking._id.toString(),
    bookingCode: confirmedBooking.bookingCode,
    status: BOOKING_STATUS.CONFIRMED,
    eventTitle: populated?.event?.title,
  });

  await createAndEmitNotification({
    userId: existing.user,
    type: 'BOOKING_CONFIRMED',
    title: 'Booking Confirmed!',
    message: `Your booking ${confirmedBooking.bookingCode} for ${populated?.event?.title || 'event'} is confirmed.`,
    metadata: { bookingId: confirmedBooking._id.toString(), bookingCode: confirmedBooking.bookingCode },
  });

  return { alreadyConfirmed: false, booking: populated };
}

/**
 * Releases an expired or cancelled reservation atomically (idempotent).
 */
async function releaseReservationById(reservationId, reason = 'EXPIRED') {
  const reservation = await Reservation.findOne({ reservationId });
  if (!reservation) {
    // Still attempt Redis cleanup in case DB record never existed
    return { status: 'NOT_FOUND' };
  }

  if (reservation.status !== RESERVATION_STATUS.ACTIVE) {
    return { status: 'ALREADY_PROCESSED', currentStatus: reservation.status };
  }

  // Only expire bookings that haven't been confirmed yet
  const targetBookingStatus =
    reason === 'EXPIRED' ? BOOKING_STATUS.EXPIRED : BOOKING_STATUS.CANCELLED;

  const luaResult = await reservationRedis.releaseAtomic({
    eventId: reservation.event,
    userId: reservation.user,
    reservationId,
    fallbackQty: reservation.quantity,
    reason: reason === 'EXPIRED' ? 'EXPIRED' : 'RELEASED',
  });

  if (luaResult.currentStatus === 'CONFIRMED') {
    return { status: 'ALREADY_CONFIRMED' };
  }

  const now = new Date();
  let updatedBooking = null;

  await withTransaction(async (session) => {
    const opts = session ? { session } : {};
    const resDoc = await Reservation.findOneAndUpdate(
      { reservationId, status: RESERVATION_STATUS.ACTIVE },
      {
        $set: {
          status: reason === 'EXPIRED' ? RESERVATION_STATUS.EXPIRED : RESERVATION_STATUS.RELEASED,
          releasedAt: now,
          releaseReason: reason,
        },
      },
      { new: true, ...opts }
    );

    if (!resDoc) return;

    updatedBooking = await Booking.findOneAndUpdate(
      {
        reservationId,
        status: { $in: [BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT] },
      },
      {
        $set: {
          status: targetBookingStatus,
          ...(reason === 'EXPIRED' ? {} : { cancelledAt: now, cancellationReason: reason }),
        },
        $push: {
          stateHistory: {
            from: BOOKING_STATUS.PENDING,
            to: targetBookingStatus,
            reason,
            at: now,
          },
        },
      },
      { new: true, ...opts }
    );

    if (updatedBooking) {
      await Event.updateOne(
        { _id: reservation.event },
        {
          $inc: {
            availableTickets: reservation.quantity,
            reservedTickets: -reservation.quantity,
          },
          $set: { status: 'published' },
        },
        opts
      );
    }
  });

  if (updatedBooking) {
    // Clamp MongoDB reservedTickets >= 0 just in case of prior drift
    await Event.updateOne(
      { _id: reservation.event, reservedTickets: { $lt: 0 } },
      { $set: { reservedTickets: 0 } }
    );
    await cacheRedis.invalidateEventCaches(reservation.event);
    const snapshot = await inventoryRedis.getSnapshot(reservation.event);
    if (snapshot) emitInventoryUpdate(reservation.event, snapshot);

    if (reason === 'EXPIRED') {
      emitUserNotification(reservation.user, 'reservation:expired', {
        reservationId,
        bookingId: updatedBooking._id.toString(),
        message: 'Your 5-minute ticket reservation has expired and tickets were released.',
      });
      await createAndEmitNotification({
        userId: reservation.user,
        type: 'RESERVATION_EXPIRED',
        title: 'Reservation Expired',
        message: `Your hold for booking ${updatedBooking.bookingCode} expired. The tickets have been returned to inventory.`,
        metadata: { bookingId: updatedBooking._id.toString(), reservationId },
      });
    }
  }

  return { status: 'OK', releasedQty: reservation.quantity, luaResult };
}

/**
 * Cancels an eligible booking (PENDING, AWAITING_PAYMENT, or CONFIRMED).
 */
async function cancelBooking({ bookingId, user, reason = 'User requested cancellation', req = null }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');

  const isOwner = booking.user.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw ApiError.forbidden('You can only cancel your own bookings');
  }

  if ([BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT].includes(booking.status)) {
    await cancelReservationExpiryJob(booking.reservationId);
    await releaseReservationById(booking.reservationId, reason);
    const refreshed = await Booking.findById(bookingId).populate('event');
    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'BOOKING_CANCELLED',
      resourceType: 'Booking',
      resourceId: bookingId,
      req,
      details: { previousStatus: booking.status, reason },
    });
    return refreshed;
  }

  if (booking.status === BOOKING_STATUS.CONFIRMED) {
    const event = await Event.findById(booking.event);
    if (event && new Date(event.eventDate).getTime() <= Date.now() && user.role !== 'admin') {
      throw ApiError.badRequest('Cannot cancel booking after event has started', 'EVENT_STARTED');
    }

    await inventoryRedis.restoreAfterRefund(booking.event, booking.user, booking.quantity);

    const now = new Date();
    booking.status = BOOKING_STATUS.CANCELLED;
    booking.cancelledAt = now;
    booking.cancellationReason = reason;
    booking.stateHistory.push({
      from: BOOKING_STATUS.CONFIRMED,
      to: BOOKING_STATUS.CANCELLED,
      reason,
      at: now,
    });
    await booking.save();

    await Event.updateOne(
      { _id: booking.event },
      {
        $inc: { availableTickets: booking.quantity, soldTickets: -booking.quantity },
        $set: { status: 'published' },
      }
    );
    await cacheRedis.invalidateEventCaches(booking.event);

    const snapshot = await inventoryRedis.getSnapshot(booking.event);
    if (snapshot) emitInventoryUpdate(booking.event, snapshot);

    await createAndEmitNotification({
      userId: booking.user,
      type: 'BOOKING_CANCELLED',
      title: 'Booking Cancelled',
      message: `Booking ${booking.bookingCode} has been cancelled.`,
      metadata: { bookingId: booking._id.toString() },
    });

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'CONFIRMED_BOOKING_CANCELLED',
      resourceType: 'Booking',
      resourceId: bookingId,
      req,
      details: { reason },
    });

    // If a successful payment exists, mark refund eligibility info
    const payment = await Payment.findOne({ booking: booking._id, status: PAYMENT_STATUS.SUCCESS });
    return { ...booking.toJSON(), refundEligible: Boolean(payment) };
  }

  throw ApiError.conflict(`Booking in status ${booking.status} cannot be cancelled`, 'CANNOT_CANCEL');
}

module.exports = {
  createAtomicReservationAndBooking,
  confirmBooking,
  releaseReservationById,
  cancelBooking,
  assertFlashSaleActive,
};
