const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const mongoose = require('mongoose');
const env = require('./config/env');
const { getRedisClient } = require('./config/redis');
const telemetryMiddleware = require('./middleware/telemetry');
const createRateLimiter = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const eventRoutes = require('./routes/eventRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const queueRoutes = require('./routes/queueRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const paymentController = require('./controllers/paymentController');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // CORS
  const allowedOrigins = env.clientUrl.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(compression());
  app.use(cookieParser());
  if (!env.isTest) {
    app.use(morgan('short'));
  }

  app.use(telemetryMiddleware);

  // Mount Razorpay webhook with raw body BEFORE express.json() so HMAC verification is exact
  app.post(
    `${env.apiPrefix}/payments/webhook`,
    express.raw({ type: 'application/json' }),
    paymentController.razorpayWebhook
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Health check endpoint (used by Docker / orchestrators / load balancers)
  app.get('/health', async (_req, res) => {
    const mongoOk = mongoose.connection.readyState === 1;
    let redisOk = false;
    try {
      const pong = await getRedisClient().ping();
      redisOk = pong === 'PONG';
    } catch (_err) {
      redisOk = false;
    }
    const status = mongoOk && redisOk ? 200 : 503;
    return res.status(status).json({
      success: status === 200,
      status: status === 200 ? 'healthy' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      services: {
        mongodb: mongoOk ? 'connected' : 'disconnected',
        redis: redisOk ? 'connected' : 'disconnected',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Global rate limiter for API routes
  if (!env.isTest) {
    app.use(
      env.apiPrefix,
      createRateLimiter({
        scope: 'global',
        max: env.rateLimit.globalMax,
        windowSec: env.rateLimit.globalWindowSec,
        keyGenerator: (req) => req.ip,
      })
    );
  }

  // API Routes
  const api = env.apiPrefix;
  app.use(`${api}/auth`, authRoutes);
  app.use(`${api}/users`, userRoutes);
  app.use(`${api}/events`, eventRoutes);
  app.use(`${api}/bookings`, bookingRoutes);
  app.use(`${api}/reservations`, reservationRoutes);
  app.use(`${api}/payments`, paymentRoutes);
  app.use(`${api}/queue`, queueRoutes);
  app.use(`${api}/notifications`, notificationRoutes);
  app.use(`${api}/admin`, adminRoutes);
  app.use(`${api}/analytics`, analyticsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
