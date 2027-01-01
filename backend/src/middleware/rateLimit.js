const rateLimitRedisService = require('../redis/rateLimitService');
const ApiError = require('../utils/ApiError');

function createRateLimiter({ scope, max, windowSec, keyGenerator }) {
  return async (req, res, next) => {
    const identifier = keyGenerator
      ? keyGenerator(req)
      : req.user?._id?.toString() || req.ip || 'unknown';
    const result = await rateLimitRedisService.consume(scope, identifier, max, windowSec);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(result.resetInSeconds));

    if (!result.allowed) {
      return next(
        ApiError.tooManyRequests(
          `Rate limit exceeded for ${scope}. Retry in ${result.resetInSeconds}s.`,
          'RATE_LIMITED'
        )
      );
    }
    return next();
  };
}

module.exports = createRateLimiter;
