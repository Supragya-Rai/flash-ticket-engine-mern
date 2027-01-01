const Redis = require('ioredis');
const env = require('./env');
const logger = require('./logger');

let primaryClient = null;
let subscriberClient = null;
let publisherClient = null;
let bullmqConnection = null;

function createRedisClient(label = 'primary', extraOptions = {}) {
  const client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: extraOptions.maxRetriesPerRequest !== undefined ? extraOptions.maxRetriesPerRequest : 3,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      if (env.isTest && times > 2) return null;
      return Math.min(times * 200, 3000);
    },
    ...extraOptions,
  });

  client.on('connect', () => logger.info(`Redis [${label}] connected`));
  client.on('ready', () => logger.info(`Redis [${label}] ready`));
  client.on('error', (err) => logger.warn(`Redis [${label}] error: ${err.message}`));
  return client;
}

function getRedisClient() {
  if (!primaryClient) {
    primaryClient = createRedisClient('primary');
  }
  return primaryClient;
}

function getBullMQConnection() {
  if (!bullmqConnection) {
    // BullMQ requires maxRetriesPerRequest: null on blocking worker connections
    bullmqConnection = createRedisClient('bullmq', { maxRetriesPerRequest: null });
  }
  return bullmqConnection;
}

function getPubSubClients() {
  if (!publisherClient) {
    publisherClient = createRedisClient('socket-pub', { maxRetriesPerRequest: null });
  }
  if (!subscriberClient) {
    subscriberClient = createRedisClient('socket-sub', { maxRetriesPerRequest: null });
  }
  return { pubClient: publisherClient, subClient: subscriberClient };
}

function setRedisClient(mockOrCustomClient) {
  primaryClient = mockOrCustomClient;
}

async function closeRedisClients() {
  const clients = [primaryClient, subscriberClient, publisherClient, bullmqConnection].filter(Boolean);
  await Promise.allSettled(clients.map((c) => c.quit()));
  primaryClient = null;
  subscriberClient = null;
  publisherClient = null;
  bullmqConnection = null;
}

module.exports = {
  getRedisClient,
  getBullMQConnection,
  getPubSubClients,
  setRedisClient,
  closeRedisClients,
};
