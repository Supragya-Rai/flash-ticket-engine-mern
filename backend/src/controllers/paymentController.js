const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const paymentService = require('../services/paymentService');

const createOrder = asyncHandler(async (req, res) => {
  const order = await paymentService.createPaymentOrder({
    bookingId: req.body.bookingId,
    user: req.user,
    req,
  });
  return sendSuccess(res, 201, 'Razorpay payment order created', order);
});

const verifyPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyPaymentSignature({
    ...req.body,
    user: req.user,
    req,
  });
  return sendSuccess(
    res,
    200,
    result.alreadyProcessed ? 'Payment already verified' : 'Payment verified and booking confirmed',
    result
  );
});

const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const webhookEventId = req.headers['x-razorpay-event-id'];
  const result = await paymentService.handleRazorpayWebhook({
    rawBody: req.body,
    signature,
    webhookEventId,
  });
  return sendSuccess(res, 200, 'Webhook received', result);
});

const refund = asyncHandler(async (req, res) => {
  const result = await paymentService.refundPayment({
    paymentId: req.params.id,
    user: req.user,
    reason: req.body.reason,
    req,
  });
  return sendSuccess(res, 200, result.alreadyRefunded ? 'Already refunded' : 'Refund processed', result);
});

const getPaymentHistory = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { user: req.user._id };
  const payments = await Payment.find(filter)
    .populate('booking', 'bookingCode status quantity totalAmount')
    .populate('event', 'title eventDate')
    .sort({ createdAt: -1 })
    .limit(50);
  return sendSuccess(res, 200, 'Payment history fetched', payments);
});

module.exports = { createOrder, verifyPayment, razorpayWebhook, refund, getPaymentHistory };
