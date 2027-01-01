const { z } = require('zod');

const createReservationSchema = z.object({
  eventId: z.string().min(12),
  quantity: z.coerce.number().int().min(1).max(20),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  queueAdmissionToken: z.string().optional(),
});

const createBookingSchema = z.object({
  eventId: z.string().min(12),
  quantity: z.coerce.number().int().min(1).max(20),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  queueAdmissionToken: z.string().optional(),
});

const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300).optional().default('User requested cancellation'),
});

const createPaymentOrderSchema = z.object({
  bookingId: z.string().min(12),
});

const verifyPaymentSchema = z.object({
  bookingId: z.string().min(12),
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

const refundPaymentSchema = z.object({
  reason: z.string().trim().max(300).optional().default('Customer refund requested'),
});

module.exports = {
  createReservationSchema,
  createBookingSchema,
  cancelBookingSchema,
  createPaymentOrderSchema,
  verifyPaymentSchema,
  refundPaymentSchema,
};
