const http = require('http');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const { getRedisClient, closeRedisClients } = require('./config/redis');
const { initSocketServer } = require('./sockets/socketServer');
const { initQueues, closeQueues } = require('./queues/queueManager');
const { startWorkers, stopWorkers } = require('./workers/workerRunner');
const { reconcileInventory } = require('./services/reconciliationService');
const createApp = require('./app');

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);

  // Connect MongoDB
  await connectDatabase();

  // Initialize Redis client (non-fatal startup log if Redis is still booting)
  const redis = getRedisClient();
  try {
    await redis.ping();
    logger.info('Redis ping succeeded');
    // Sync inventory counters from MongoDB source of truth on startup
    await reconcileInventory();
  } catch (err) {
    logger.warn('Redis unavailable at startup — booking engine requires Redis to execute Lua scripts', {
      error: err.message,
    });
  }

  // Initialize Socket.IO
  initSocketServer(server);

  // Initialize BullMQ queues & background workers
  initQueues();
  startWorkers();

  server.listen(env.port, () => {
    logger.info(`Flash Ticket Engine API running on http://localhost:${env.port} (${env.nodeEnv})`);
    logger.info(`Health endpoint: http://localhost:${env.port}/health`);
  });

  // Graceful shutdown
  const shutdown = async (signal) => {
    logger.info(`${signal} received; shutting down gracefully...`);
    server.close(async () => {
      await stopWorkers();
      await closeQueues();
      await closeRedisClients();
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal startup error', { error: err.message, stack: err.stack });
  process.exit(1);
});
