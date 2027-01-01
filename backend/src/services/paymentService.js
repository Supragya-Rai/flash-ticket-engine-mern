const crypto = require('crypto');
const Razorpay = require('razorpay');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Event = require('../models/Event');
const env = require('../config/env');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');
const { BOOKING_STATUS, PAYMENT_STATUS } = require('../utils/stateMachine');
const { timingSafeCompare } = require('../utils/tokens');
const reservationRedis = require('../redis/reservationService');
const inventoryRedis = require('../redis/inventoryService');
const cacheRedis = require('../redis/cacheService');
const { confirmBooking } = require('./bookingEngineService');
const { createAndEmitNotification } = require('./notificationService');
const { emitInventoryUpdate } = require('../sockets/socketServer');
const { recordAudit } = require('./auditService');

let razorpayClient = null;

function getRazorpayClient() {
  if (!env.razorpay.keyId || !env.razorpay.keySecret || env.razorpay.keyId.includes('xxxxx')) {
    throw ApiError.serviceUnavailable(
      'Razorpay test credentials are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.',
      'RAZORPAY_NOT_CONFIGURED'
    );
  }
  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: env.razorpay.keyId,
      key_secret: env.razorpay.keySecret,
    });
  }
  return razorpayClient;
}

async function createPaymentOrder({ bookingId, user, req = null }) {
  const booking = await Booking.findById(bookingId).populate('event', 'title');
  if (!booking) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');

  if (booking.user.toString() !== user._id.toString() && user.role !== 'admin') {
    throw ApiError.forbidden('You can only pay for your own booking');
  }
  if (booking.status === BOOKING_STATUS.CONFIRMED) {
    throw ApiError.conflict('This booking is already confirmed and paid', 'ALREADY_CONFIRMED');
  }
  if (![BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT].includes(booking.status)) {
    throw ApiError.conflict(
      `Booking is in ${booking.status} state and cannot accept payment`,
      'INVALID_BOOKING_STATE'
    );
  }
  if (new Date(booking.expiresAt).getTime() <= Date.now()) {
    throw ApiError.conflict('Your reservation has expired. Please reserve tickets again.', 'RESERVATION_EXPIRED');
  }

  // Reuse existing PENDING payment order if already created for this booking
  const existingOrder = await Payment.findOne({
    booking: booking._id,
    status: PAYMENT_STATUS.PENDING,
  });
  if (existingOrder) {
    return {
      orderId: existingOrder.razorpayOrderId,
      amount: Math.round(existingOrder.amount * 100),
      currency: existingOrder.currency,
      keyId: env.razorpay.keyId,
      bookingId: booking._id.toString(),
      bookingCode: booking.bookingCode,
      eventTitle: booking.event?.title,
    };
  }

  const client = getRazorpayClient();
  const amountPaise = Math.round(booking.totalAmount * 100);
  const rpOrder = await client.orders.create({
    amount: amountPaise,
    currency: booking.currency || 'INR',
    receipt: booking.bookingCode,
    notes: {
      bookingId: booking._id.toString(),
      eventId: booking.event._id.toString(),
      userId: user._id.toString(),
    },
  });

  const payment = await Payment.create({
    booking: booking._id,
    user: user._id,
    event: booking.event._id,
    razorpayOrderId: rpOrder.id,
    amount: booking.totalAmount,
    currency: rpOrder.currency || 'INR',
    status: PAYMENT_STATUS.PENDING,
  });

  booking.payment = payment._id;
  if (booking.status === BOOKING_STATUS.PENDING) {
    booking.status = BOOKING_STATUS.AWAITING_PAYMENT;
    booking.stateHistory.push({
      from: BOOKING_STATUS.PENDING,
      to: BOOKING_STATUS.AWAITING_PAYMENT,
      reason: `Razorpay order ${rpOrder.id} created`,
    });
  }
  await booking.save();

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PAYMENT_ORDER_CREATED',
    resourceType: 'Payment',
    resourceId: payment._id,
    req,
    details: { razorpayOrderId: rpOrder.id, amount: booking.totalAmount },
  });

  return {
    orderId: rpOrder.id,
    amount: amountPaise,
    currency: rpOrder.currency || 'INR',
    keyId: env.razorpay.keyId,
    bookingId: booking._id.toString(),
    bookingCode: booking.bookingCode,
    eventTitle: booking.event?.title,
  };
}

/**
 * Verifies Razorpay HMAC-SHA256 payment signature strictly on the backend.
 * Never trusts payment success claims directly from the client.
 */
async function verifyPaymentSignature({
  bookingId,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
  user,
  req = null,
}) {
  if (!env.razorpay.keySecret) {
    throw ApiError.serviceUnavailable('Razorpay secret not configured', 'RAZORPAY_NOT_CONFIGURED');
  }

  const payment = await Payment.findOne({ booking: bookingId, razorpayOrderId: razorpay_order_id });
  if (!payment) {
    throw ApiError.notFound('Payment order not found for this booking', 'PAYMENT_ORDER_NOT_FOUND');
  }
  if (payment.user.toString() !== user._id.toString() && user.role !== 'admin') {
    throw ApiError.forbidden('Forbidden');
  }

  // Idempotent return if already verified
  if (payment.status === PAYMENT_STATUS.SUCCESS) {
    const booking = await Booking.findById(bookingId).populate('event');
    return { alreadyProcessed: true, payment, booking };
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (!timingSafeCompare(expectedSignature, razorpay_signature)) {
    payment.status = PAYMENT_STATUS.FAILED;
    payment.failureReason = 'Invalid Razorpay signature';
    await payment.save();

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'PAYMENT_SIGNATURE_INVALID',
      resourceType: 'Payment',
      resourceId: payment._id,
      req,
      details: { razorpay_order_id, razorpay_payment_id },
    });

    throw ApiError.badRequest('Payment signature verification failed', 'INVALID_SIGNATURE');
  }

  // Conditional atomic update prevents double payment confirmation
  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: PAYMENT_STATUS.PENDING },
    {
      $set: {
        status: PAYMENT_STATUS.SUCCESS,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        paidAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updatedPayment) {
    const current = await Payment.findById(payment._id);
    const booking = await Booking.findById(bookingId).populate('event');
    return { alreadyProcessed: true, payment: current, booking };
  }

  const result = await confirmBooking({
    bookingId,
    paymentId: updatedPayment._id,
    reason: `Razorpay payment verified (${razorpay_payment_id})`,
  });

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PAYMENT_VERIFIED',
    resourceType: 'Payment',
    resourceId: updatedPayment._id,
    req,
    details: { razorpay_payment_id, bookingId },
  });

  return {
    alreadyProcessed: result.alreadyConfirmed,
    payment: updatedPayment,
    booking: result.booking,
  };
}

/**
 * Idempotent Razorpay webhook processor verifying raw request body signature.
 */
async function handleRazorpayWebhook({ rawBody, signature, webhookEventId }) {
  if (!env.razorpay.webhookSecret) {
    throw ApiError.serviceUnavailable('Razorpay webhook secret not configured', 'WEBHOOK_SECRET_MISSING');
  }
  if (!signature) {
    throw ApiError.badRequest('Missing x-razorpay-signature header', 'SIGNATURE_MISSING');
  }

  const expected = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(rawBody)
    .digest('hex');

  if (!timingSafeCompare(expected, signature)) {
    throw ApiError.badRequest('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const event = JSON.parse(rawBody.toString('utf8'));
  const eventId = webhookEventId || `${event.event}:${event.payload?.payment?.entity?.id || Date.now()}`;

  // Redis NX lock for fast deduplication
  try {
    const isNew = await reservationRedis.markWebhookProcessed(eventId);
    if (!isNew) {
      return { duplicate: true, eventId, status: 'ALREADY_PROCESSED' };
    }
  } catch (_err) {
    // Fallback to DB processedWebhookEvents check below
  }

  const eventType = event.event;
  const paymentEntity = event.payload?.payment?.entity;
  const orderId = paymentEntity?.order_id;
  if (!orderId) {
    return { status: 'IGNORED', eventType };
  }

  const payment = await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment) {
    return { status: 'PAYMENT_NOT_FOUND', orderId };
  }

  if (payment.processedWebhookEvents.some((e) => e.eventId === eventId)) {
    return { duplicate: true, eventId, status: 'ALREADY_PROCESSED' };
  }

  payment.processedWebhookEvents.push({ eventId, eventType, processedAt: new Date() });

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    if (payment.status !== PAYMENT_STATUS.SUCCESS) {
      payment.status = PAYMENT_STATUS.SUCCESS;
      payment.razorpayPaymentId = paymentEntity.id;
      payment.paidAt = new Date();
      await payment.save();
      await confirmBooking({
        bookingId: payment.booking,
        paymentId: payment._id,
        reason: `Webhook ${eventType} (${paymentEntity.id})`,
      });
    } else {
      await payment.save();
    }
  } else if (eventType === 'payment.failed') {
    if (payment.status === PAYMENT_STATUS.PENDING) {
      payment.status = PAYMENT_STATUS.FAILED;
      payment.failureReason = paymentEntity.error_description || 'Payment failed';
      await payment.save();

      await Booking.updateOne(
        { _id: payment.booking, status: { $in: [BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT] } },
        {
          $set: { paymentStatus: PAYMENT_STATUS.FAILED },
          $push: {
            stateHistory: {
              from: BOOKING_STATUS.AWAITING_PAYMENT,
              to: BOOKING_STATUS.AWAITING_PAYMENT,
              reason: `Payment failed via webhook: ${payment.failureReason}`,
            },
          },
        }
      );

      await createAndEmitNotification({
        userId: payment.user,
        type: 'PAYMENT_FAILED',
        title: 'Payment Failed',
        message: `Payment failed: ${payment.failureReason}. You can retry before your reservation expires.`,
        metadata: { bookingId: payment.booking.toString() },
      });
    } else {
      await payment.save();
    }
  } else if (eventType === 'refund.processed') {
    payment.status = PAYMENT_STATUS.REFUNDED;
    payment.refundedAt = new Date();
    payment.refundId = event.payload?.refund?.entity?.id || payment.refundId;
    await payment.save();
  } else {
    await payment.save();
  }

  logger.info('Processed Razorpay webhook', { eventId, eventType, orderId });
  return { duplicate: false, eventId, eventType, status: 'PROCESSED' };
}

/**
 * Initiates a Razorpay refund and transitions booking/payment state.
 */
async function refundPayment({ paymentId, user, reason = 'Customer refund requested', req = null }) {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');

  if (payment.user.toString() !== user._id.toString() && user.role !== 'admin') {
    throw ApiError.forbidden('Not authorized to refund this payment');
  }
  if (payment.status === PAYMENT_STATUS.REFUNDED) {
    return { alreadyRefunded: true, payment };
  }
  if (payment.status !== PAYMENT_STATUS.SUCCESS || !payment.razorpayPaymentId) {
    throw ApiError.badRequest('Only successful payments can be refunded', 'NOT_REFUNDABLE');
  }

  const client = getRazorpayClient();
  const refund = await client.payments.refund(payment.razorpayPaymentId, {
    amount: Math.round(payment.amount * 100),
    notes: { reason, paymentId: payment._id.toString() },
  });

  payment.status = PAYMENT_STATUS.REFUNDED;
  payment.refundId = refund.id;
  payment.refundedAt = new Date();
  await payment.save();

  const booking = await Booking.findById(payment.booking);
  if (booking && booking.status !== BOOKING_STATUS.REFUNDED) {
    const wasConfirmed = booking.status === BOOKING_STATUS.CONFIRMED;
    const prev = booking.status;
    booking.status = BOOKING_STATUS.REFUNDED;
    booking.paymentStatus = PAYMENT_STATUS.REFUNDED;
    booking.stateHistory.push({
      from: prev,
      to: BOOKING_STATUS.REFUNDED,
      reason: `Refund ${refund.id}: ${reason}`,
    });
    await booking.save();

    if (wasConfirmed) {
      await inventoryRedis.restoreAfterRefund(booking.event, booking.user, booking.quantity);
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
    }
  }

  await createAndEmitNotification({
    userId: payment.user,
    type: 'PAYMENT_REFUNDED',
    title: 'Refund Initiated',
    message: `A refund of INR ${payment.amount} (${refund.id}) has been processed.`,
    metadata: { paymentId: payment._id.toString(), refundId: refund.id },
  });

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PAYMENT_REFUNDED',
    resourceType: 'Payment',
    resourceId: payment._id,
    req,
    details: { refundId: refund.id, amount: payment.amount, reason },
  });

  return { alreadyRefunded: false, payment, refund };
}

module.exports = {
  createPaymentOrder,
  verifyPaymentSignature,
  handleRazorpayWebhook,
  refundPayment,
};
