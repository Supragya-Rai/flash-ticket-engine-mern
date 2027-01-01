const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  generateSecureToken,
} = require('../utils/tokens');
const rateLimitRedisService = require('../redis/rateLimitService');
const { recordAudit } = require('./auditService');

const REFRESH_TTL_SEC = 7 * 24 * 60 * 60;

async function issueAuthTokens(user) {
  const accessToken = signAccessToken(user);
  const { token: refreshToken, jti } = signRefreshToken(user);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SEC * 1000);

  user.refreshTokens.push({
    jti,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });
  // Keep at most 10 active sessions per user
  if (user.refreshTokens.length > 10) {
    user.refreshTokens = user.refreshTokens.slice(-10);
  }
  user.lastLoginAt = new Date();
  await user.save();

  try {
    await rateLimitRedisService.storeRefreshSession(jti, user._id, REFRESH_TTL_SEC);
  } catch (_err) {
    // DB still holds refreshTokens for validation
  }

  return { accessToken, refreshToken, expiresAt };
}

async function register({ name, email, password, role = 'customer', phone = '' }, req = null) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }
  // Never allow self-registration as admin
  const safeRole = role === 'organizer' ? 'organizer' : 'customer';

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password,
    role: safeRole,
    phone,
  });

  const tokens = await issueAuthTokens(user);
  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'USER_REGISTERED',
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  return { user: user.toJSON(), ...tokens };
}

async function login({ email, password }, req = null) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (user.status === 'suspended') {
    throw ApiError.forbidden('Account is suspended. Please contact support.', 'ACCOUNT_SUSPENDED');
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const tokens = await issueAuthTokens(user);
  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'USER_LOGIN',
    resourceType: 'User',
    resourceId: user._id,
    req,
  });

  return { user: user.toJSON(), ...tokens };
}

async function refresh(refreshToken) {
  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token missing', 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (_err) {
    throw ApiError.unauthorized('Invalid or expired refresh token', 'REFRESH_TOKEN_INVALID');
  }

  const user = await User.findById(decoded.sub);
  if (!user || user.status === 'suspended') {
    throw ApiError.unauthorized('User unavailable', 'USER_UNAVAILABLE');
  }

  const incomingHash = hashToken(refreshToken);
  const idx = user.refreshTokens.findIndex(
    (rt) => rt.jti === decoded.jti && rt.tokenHash === incomingHash && rt.expiresAt > new Date()
  );

  if (idx === -1) {
    // Possible token reuse attack -> revoke all sessions
    user.refreshTokens = [];
    await user.save();
    throw ApiError.unauthorized('Refresh token revoked or reused', 'REFRESH_TOKEN_REVOKED');
  }

  // Rotate refresh token
  user.refreshTokens.splice(idx, 1);
  try {
    await rateLimitRedisService.revokeRefreshSession(decoded.jti);
  } catch (_err) {
    // ignore
  }

  const tokens = await issueAuthTokens(user);
  return { user: user.toJSON(), ...tokens };
}

async function logout(userId, refreshToken) {
  if (!refreshToken) return;
  try {
    const decoded = verifyRefreshToken(refreshToken);
    await User.updateOne({ _id: userId }, { $pull: { refreshTokens: { jti: decoded.jti } } });
    await rateLimitRedisService.revokeRefreshSession(decoded.jti);
  } catch (_err) {
    // Even if expired, clear cookie silently
  }
}

async function forgotPassword(email) {
  const user = await User.findOne({ email: email.toLowerCase() });
  // Always return generic message to prevent email enumeration
  if (!user) {
    return { message: 'If an account exists for that email, password reset instructions have been issued.' };
  }
  const rawToken = generateSecureToken(24);
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  // In production, send via email provider (SES/SendGrid/SMTP).
  // Return preview token only outside production for local testing convenience.
  const payload = {
    message: 'If an account exists for that email, password reset instructions have been issued.',
  };
  if (process.env.NODE_ENV !== 'production') {
    payload.devResetToken = rawToken;
  }
  return payload;
}

async function resetPassword({ token, password }) {
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    throw ApiError.badRequest('Invalid or expired password reset token', 'RESET_TOKEN_INVALID');
  }

  user.password = password;
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.refreshTokens = [];
  await user.save();

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET',
    resourceType: 'User',
    resourceId: user._id,
  });

  return { message: 'Password has been reset successfully. Please log in.' };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
};
