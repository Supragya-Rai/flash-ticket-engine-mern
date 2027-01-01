const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const env = require('../config/env');

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpiresIn }
  );
}

function signRefreshToken(user) {
  const jti = uuidv4();
  const token = jwt.sign(
    {
      sub: user._id.toString(),
      jti,
      type: 'refresh',
    },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );
  return { token, jti };
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwt.refreshSecret);
}

function signQueueAdmissionToken({ eventId, userId, expiresInSec }) {
  return jwt.sign(
    {
      sub: userId.toString(),
      eventId: eventId.toString(),
      type: 'queue_admission',
      jti: uuidv4(),
    },
    env.jwt.queueTokenSecret,
    { expiresIn: expiresInSec || env.waitingRoom.admissionTtlSeconds }
  );
}

function verifyQueueAdmissionToken(token) {
  return jwt.verify(token, env.jwt.queueTokenSecret);
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  signQueueAdmissionToken,
  verifyQueueAdmissionToken,
  hashToken,
  generateSecureToken,
  timingSafeCompare,
};
