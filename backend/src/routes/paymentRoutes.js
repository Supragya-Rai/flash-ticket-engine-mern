const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createPaymentOrderSchema,
  verifyPaymentSchema,
  refundPaymentSchema,
} = require('../validators/bookingValidator');

// Webhook MUST be mounted with raw body in app.js BEFORE express.json()!
router.post('/webhook', express.raw({ type: 'application/json' }), paymentController.razorpayWebhook);

router.use(authenticate);
router.post('/create-order', validate(createPaymentOrderSchema), paymentController.createOrder);
router.post('/verify', validate(verifyPaymentSchema), paymentController.verifyPayment);
router.post('/:id/refund', validate(refundPaymentSchema), paymentController.refund);
router.get('/history', paymentController.getPaymentHistory);

module.exports = router;
