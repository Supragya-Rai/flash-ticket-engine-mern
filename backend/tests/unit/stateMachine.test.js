const {
  BOOKING_STATUS,
  canTransitionBooking,
  getPreviousStatusesFor,
} = require('../../src/utils/stateMachine');

describe('Booking State Machine', () => {
  test('allows valid forward lifecycle transitions', () => {
    expect(canTransitionBooking(BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.PENDING, BOOKING_STATUS.CONFIRMED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.PENDING, BOOKING_STATUS.EXPIRED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.AWAITING_PAYMENT, BOOKING_STATUS.CONFIRMED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.REFUNDED)).toBe(true);
  });

  test('blocks invalid transitions from terminal states', () => {
    expect(canTransitionBooking(BOOKING_STATUS.EXPIRED, BOOKING_STATUS.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.FAILED, BOOKING_STATUS.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.REFUNDED, BOOKING_STATUS.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.PENDING)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.EXPIRED)).toBe(false);
  });

  test('returns accurate allowed previous states for CONFIRMED', () => {
    const prev = getPreviousStatusesFor(BOOKING_STATUS.CONFIRMED);
    expect(prev).toEqual(expect.arrayContaining([BOOKING_STATUS.PENDING, BOOKING_STATUS.AWAITING_PAYMENT]));
    expect(prev).not.toContain(BOOKING_STATUS.EXPIRED);
    expect(prev).not.toContain(BOOKING_STATUS.CONFIRMED);
  });
});
