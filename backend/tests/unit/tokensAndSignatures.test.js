const crypto = require('crypto');
const {
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  signQueueAdmissionToken,
  verifyQueueAdmissionToken,
  timingSafeCompare,
} = require('../../src/utils/tokens');

describe('Tokens & Signature Security Utilities', () => {
  const mockUser = {
    _id: '507f1f77bcf86cd799439011',
    email: 'buyer@flashticket.dev',
    role: 'customer',
    name: 'Test Buyer',
  };

  test('signs and verifies JWT access token', () => {
    const token = signAccessToken(mockUser);
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe(mockUser._id);
    expect(decoded.role).toBe('customer');
  });

  test('signs and verifies JWT refresh token with unique jti', () => {
    const first = signRefreshToken(mockUser);
    const second = signRefreshToken(mockUser);
    expect(first.jti).not.toBe(second.jti);
    const decoded = verifyRefreshToken(first.token);
    expect(decoded.jti).toBe(first.jti);
    expect(decoded.type).toBe('refresh');
  });

  test('signs and verifies waiting room admission token', () => {
    const token = signQueueAdmissionToken({
      eventId: '507f1f77bcf86cd799439022',
      userId: mockUser._id,
      expiresInSec: 120,
    });
    const decoded = verifyQueueAdmissionToken(token);
    expect(decoded.eventId).toBe('507f1f77bcf86cd799439022');
    expect(decoded.sub).toBe(mockUser._id);
  });

  test('timingSafeCompare validates HMAC-SHA256 Razorpay signatures strictly', () => {
    const secret = 'rzp_test_secret_123';
    const orderId = 'order_ABC123';
    const paymentId = 'pay_XYZ789';
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(timingSafeCompare(expected, expected)).toBe(true);
    expect(timingSafeCompare(expected, `${expected.slice(0, -1)}0`)).toBe(false);
    expect(timingSafeCompare(expected, 'short')).toBe(false);
  });
});
