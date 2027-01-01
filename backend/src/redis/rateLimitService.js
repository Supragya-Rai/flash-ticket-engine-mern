const { getRedisClient } = require('../config/redis');
const keys = require('./keys');
const logger = require('../config/logger');

class RateLimitRedisService {
  /**
   * Fixed-window atomic counter in Redis using INCR + EXPIRE on first hit.
   * Fails open if Redis is momentarily unavailable so legitimate traffic is not hard-down.
   */
  async consume(scope, identifier, limit, windowSeconds) {
    try {
      const client = getRedisClient();
      const key = keys.rateLimit(scope, identifier);
      const current = await client.incr(key);
      if (current === 1) {
        await client.expire(key, windowSeconds);
      }
      const ttl = await client.ttl(key);
      return {
        allowed: current <= limit,
        current,
        remaining: Math.max(0, limit - current),
        resetInSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch (err) {
      logger.warn('Rate limiter Redis error; failing open', { scope, error: err.message });
      return {
        allowed: true,
        current: 0,
        remaining: limit,
        resetInSeconds: windowSeconds,
      };
    }
  }

  async storeRefreshSession(jti, userId, ttlSeconds) {
    await getRedisClient().set(keys.refreshSession(jti), userId.toString(), 'EX', ttlSeconds);
  }

  async isRefreshSessionValid(jti) {
    const val = await getRedisClient().get(keys.refreshSession(jti));
    return Boolean(val);
  }

  async revokeRefreshSession(jti) {
    await getRedisClient().del(keys.refreshSession(jti));
  }
}

module.exports = new RateLimitRedisService();
