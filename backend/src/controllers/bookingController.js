const Booking = require('../models/Booking');
const Reservation = require('../models/Reservation');
const Event = require('../models/Event');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const ApiError = require('../utils/ApiError');
const bookingEngine = require('../services/bookingEngineService');
const { generateTicketPdf } = require('../utils/ticketPdf');

const createBooking = asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
  const result = await bookingEngine.createAtomicReservationAndBooking({
    user: req.user,
    eventId: req.body.eventId,
    quantity: req.body.quantity,
    idempotencyKey,
    req,
  });

  const statusCode = result.duplicate ? 200 : 201;
  return sendSuccess(
    res,
    statusCode,
    result.duplicate ? 'Duplicate request; returning existing booking' : 'Tickets reserved successfully for 5 minutes',
    result
  );
});

const getMyBookings = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const filter = { user: req.user._id };
  if (req.query.status) filter.status = req.query.status;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('event', 'title venue city eventDate poster category ticketPrice status')
      .populate('payment', 'status razorpayOrderId razorpayPaymentId paidAt refundedAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Bookings fetched', bookings, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

const getBookingById = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('event', 'title description venue city eventDate poster category ticketPrice currency organizer')
    .populate('reservation')
    .populate('payment', 'status razorpayOrderId razorpayPaymentId paidAt refundedAt refundId failureReason amount');

  if (!booking) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');

  const isOwner = booking.user.toString() === req.user._id.toString();
  const isOrganizer =
    req.user.role === 'organizer' && booking.event?.organizer?.toString() === req.user._id.toString();
  if (!isOwner && !isOrganizer && req.user.role !== 'admin') {
    throw ApiError.forbidden('You do not have access to this booking');
  }

  return sendSuccess(res, 200, 'Booking details fetched', { booking });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingEngine.cancelBooking({
    bookingId: req.params.id,
    user: req.user,
    reason: req.body.reason,
    req,
  });
  return sendSuccess(res, 200, 'Booking cancelled successfully', { booking });
});

const downloadTicket = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  if (booking.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw ApiError.forbidden('Forbidden');
  }
  if (booking.status !== 'CONFIRMED') {
    throw ApiError.badRequest('Ticket confirmation PDF is only available for confirmed bookings', 'NOT_CONFIRMED');
  }

  const [event, user] = await Promise.all([
    Event.findById(booking.event),
    User.findById(booking.user),
  ]);

  const pdfBuffer = await generateTicketPdf(booking, event, user);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ticket-${booking.bookingCode}.pdf"`);
  return res.send(pdfBuffer);
});

// Reservations endpoints
const createReservation = asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
  const result = await bookingEngine.createAtomicReservationAndBooking({
    user: req.user,
    eventId: req.body.eventId,
    quantity: req.body.quantity,
    idempotencyKey,
    req,
  });
  return sendSuccess(res, result.duplicate ? 200 : 201, 'Reservation processed', result);
});

const getMyReservations = asyncHandler(async (req, res) => {
  const reservations = await Reservation.find({ user: req.user._id })
    .populate('event', 'title venue city eventDate poster')
    .sort({ createdAt: -1 })
    .limit(30);
  return sendSuccess(res, 200, 'Reservations fetched', reservations);
});

const getReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findOne({ reservationId: req.params.reservationId }).populate('event');
  if (!reservation) throw ApiError.notFound('Reservation not found');
  if (reservation.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw ApiError.forbidden('Forbidden');
  }
  return sendSuccess(res, 200, 'Reservation details', { reservation });
});

const releaseReservation = asyncHandler(async (req, res) => {
  const reservation = await Reservation.findOne({ reservationId: req.params.reservationId });
  if (!reservation) throw ApiError.notFound('Reservation not found');
  if (reservation.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw ApiError.forbidden('Forbidden');
  }
  const result = await bookingEngine.releaseReservationById(req.params.reservationId, 'USER_RELEASED');
  return sendSuccess(res, 200, 'Reservation released', result);
});

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking,
  downloadTicket,
  createReservation,
  getMyReservations,
  getReservation,
  releaseReservation,
};
