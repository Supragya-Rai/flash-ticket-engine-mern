const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const createRateLimiter = require('../middleware/rateLimit');
const { enforceWaitingRoom } = require('../middleware/waitingRoom');
const env = require('../config/env');
const { createReservationSchema } = require('../validators/bookingValidator');

const resLimiter = createRateLimiter({
  scope: 'reservation',
  max: env.rateLimit.bookingMax,
  windowSec: env.rateLimit.bookingWindowSec,
});

router.use(authenticate);
router.post('/', resLimiter, validate(createReservationSchema), enforceWaitingRoom, bookingController.createReservation);
router.get('/my', bookingController.getMyReservations);
router.get('/:reservationId', bookingController.getReservation);
router.post('/:reservationId/release', bookingController.releaseReservation);

module.exports = router;
