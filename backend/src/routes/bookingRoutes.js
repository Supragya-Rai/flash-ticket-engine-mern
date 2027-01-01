const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const createRateLimiter = require('../middleware/rateLimit');
const { enforceWaitingRoom } = require('../middleware/waitingRoom');
const env = require('../config/env');
const { createBookingSchema, cancelBookingSchema } = require('../validators/bookingValidator');

const bookingLimiter = createRateLimiter({
  scope: 'booking',
  max: env.rateLimit.bookingMax,
  windowSec: env.rateLimit.bookingWindowSec,
});

router.use(authenticate);
router.post('/', bookingLimiter, validate(createBookingSchema), enforceWaitingRoom, bookingController.createBooking);
router.get('/my', bookingController.getMyBookings);
router.get('/:id', bookingController.getBookingById);
router.post('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);
router.get('/:id/ticket', bookingController.downloadTicket);

module.exports = router;
