const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const toInt = (val, fallback) => {
  const parsed = parseInt(val, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBool = (val, fallback = false) => {
  if (val === undefined || val === '') return fallback;
  return String(val).toLowerCase() === 'true';
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: toInt(process.env.PORT, 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  apiPrefix: process.env.API_PREFIX || '/api',

  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/flash_ticket_engine',

  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  redisKeyPrefix: process.env.REDIS_KEY_PREFIX || 'fte:',
  enableSocketRedisAdapter: toBool(process.env.ENABLE_SOCKET_REDIS_ADAPTER, false),
  enableWorkers: toBool(process.env.ENABLE_WORKERS, true),

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production-min-32c',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production-min-32c',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    queueTokenSecret: process.env.QUEUE_TOKEN_SECRET || 'dev-queue-token-secret-change-in-prod-32c',
  },

  cookie: {
    secure: toBool(process.env.COOKIE_SECURE, false),
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
  },

  reservation: {
    ttlSeconds: toInt(process.env.RESERVATION_TTL_SECONDS, 300),
    expirySweepMs: toInt(process.env.RESERVATION_EXPIRY_SWEEP_MS, 5000),
    reconciliationIntervalMs: toInt(process.env.RECONCILIATION_INTERVAL_MS, 60000),
    idempotencyTtlSeconds: toInt(process.env.IDEMPOTENCY_TTL_SECONDS, 86400),
  },

  waitingRoom: {
    enabled: toBool(process.env.WAITING_ROOM_ENABLED, true),
    capacity: toInt(process.env.WAITING_ROOM_CAPACITY, 50),
    batchSize: toInt(process.env.WAITING_ROOM_BATCH_SIZE, 10),
    admissionTtlSeconds: toInt(process.env.WAITING_ROOM_ADMISSION_TTL_SECONDS, 300),
    admissionIntervalMs: toInt(process.env.WAITING_ROOM_ADMISSION_INTERVAL_MS, 3000),
  },

  rateLimit: {
    globalMax: toInt(process.env.RATE_LIMIT_GLOBAL_MAX, 300),
    globalWindowSec: toInt(process.env.RATE_LIMIT_GLOBAL_WINDOW_SEC, 60),
    authMax: toInt(process.env.RATE_LIMIT_AUTH_MAX, 20),
    authWindowSec: toInt(process.env.RATE_LIMIT_AUTH_WINDOW_SEC, 60),
    bookingMax: toInt(process.env.RATE_LIMIT_BOOKING_MAX, 30),
    bookingWindowSec: toInt(process.env.RATE_LIMIT_BOOKING_WINDOW_SEC, 60),
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = env;
