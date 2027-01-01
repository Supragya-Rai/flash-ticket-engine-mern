const crypto = require('crypto');
const { getRedisClient } = require('../config/redis');
const keys = require('./keys');
const logger = require('../config/logger');

class CacheRedisService {
  async get(key) {
    try {
      const val = await getRedisClient().get(key);
      return val ? JSON.parse(val) : null;
    } catch (err) {
      logger.warn('Redis cache GET failed', { key, error: err.message });
      return null;
    }
  }

  async set(key, value, ttlSeconds = 60) {
    try {
      await getRedisClient().set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (err) {
      logger.warn('Redis cache SET failed', { key, error: err.message });
    }
  }

  async del(key) {
    try {
      await getRedisClient().del(key);
    } catch (err) {
      logger.warn('Redis cache DEL failed', { key, error: err.message });
    }
  }

  async invalidateEventCaches(eventId = null) {
    try {
      const client = getRedisClient();
      if (eventId) {
        await client.del(keys.cacheEvent(eventId.toString()));
      }
      const stream = client.scanStream({
        match: keys.cacheEventListPattern(),
        count: 100,
      });
      const pipeline = client.pipeline();
      let deleted = 0;
      for await (const batch of stream) {
        for (const k of batch) {
          pipeline.del(k);
          deleted += 1;
        }
      }
      if (deleted > 0) await pipeline.exec();
    } catch (err) {
      logger.warn('Redis event cache invalidation failed', { error: err.message });
    }
  }

  hashQuery(queryObj) {
    return crypto.createHash('sha1').update(JSON.stringify(queryObj)).digest('hex').slice(0, 16);
  }
}

module.exports = new CacheRedisService();
