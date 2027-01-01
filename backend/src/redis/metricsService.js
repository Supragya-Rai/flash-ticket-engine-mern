const { getRedisClient } = require('../config/redis');
const keys = require('./keys');

/**
 * Lightweight in-memory + Redis telemetry tracker for real-time admin monitoring.
 */
class MetricsService {
  constructor() {
    this.startedAt = Date.now();
    this.concurrentRequests = 0;
    this.recentTimestamps = [];
    this.local = {
      requests: 0,
      errors: 0,
      latencySumMs: 0,
      latencyCount: 0,
      bookingAttempts: 0,
      bookingSuccess: 0,
      bookingFailures: 0,
    };
  }

  recordRequestStart() {
    this.concurrentRequests += 1;
    this.recentTimestamps.push(Date.now());
    const cutoff = Date.now() - 60000;
    while (this.recentTimestamps.length && this.recentTimestamps[0] < cutoff) {
      this.recentTimestamps.shift();
    }
  }

  recordRequestEnd(durationMs, statusCode) {
    this.concurrentRequests = Math.max(0, this.concurrentRequests - 1);
    this.local.requests += 1;
    this.local.latencySumMs += durationMs;
    this.local.latencyCount += 1;
    if (statusCode >= 400) {
      this.local.errors += 1;
    }

    try {
      const client = getRedisClient();
      const pipeline = client.pipeline();
      pipeline.incr(keys.metricsRequests());
      pipeline.incrbyfloat(keys.metricsLatencySum(), durationMs);
      pipeline.incr(keys.metricsLatencyCount());
      if (statusCode >= 400) pipeline.incr(keys.metricsErrors());
      pipeline.exec().catch(() => {});
    } catch (_err) {
      // Telemetry must never break API requests
    }
  }

  recordBookingAttempt(outcome) {
    this.local.bookingAttempts += 1;
    if (outcome === 'success') this.local.bookingSuccess += 1;
    if (outcome === 'failure') this.local.bookingFailures += 1;
    try {
      const client = getRedisClient();
      const pipeline = client.pipeline();
      pipeline.incr(keys.metricsBookingAttempts());
      if (outcome === 'success') pipeline.incr(keys.metricsBookingSuccess());
      if (outcome === 'failure') pipeline.incr(keys.metricsBookingFailures());
      pipeline.exec().catch(() => {});
    } catch (_err) {
      // ignore
    }
  }

  async getSnapshot() {
    const now = Date.now();
    const cutoff10s = now - 10000;
    const reqLast10s = this.recentTimestamps.filter((t) => t >= cutoff10s).length;
    const requestsPerSecond = Number((reqLast10s / 10).toFixed(2));

    let stats = { ...this.local };
    try {
      const client = getRedisClient();
      const vals = await client.mget(
        keys.metricsRequests(),
        keys.metricsErrors(),
        keys.metricsLatencySum(),
        keys.metricsLatencyCount(),
        keys.metricsBookingAttempts(),
        keys.metricsBookingSuccess(),
        keys.metricsBookingFailures()
      );
      if (vals[0] !== null) {
        stats = {
          requests: parseInt(vals[0] || '0', 10),
          errors: parseInt(vals[1] || '0', 10),
          latencySumMs: parseFloat(vals[2] || '0'),
          latencyCount: parseInt(vals[3] || '0', 10),
          bookingAttempts: parseInt(vals[4] || '0', 10),
          bookingSuccess: parseInt(vals[5] || '0', 10),
          bookingFailures: parseInt(vals[6] || '0', 10),
        };
      }
    } catch (_err) {
      // fallback to local
    }

    const avgResponseTimeMs =
      stats.latencyCount > 0 ? Number((stats.latencySumMs / stats.latencyCount).toFixed(2)) : 0;
    const bookingSuccessRate =
      stats.bookingAttempts > 0
        ? Number(((stats.bookingSuccess / stats.bookingAttempts) * 100).toFixed(2))
        : 100;

    return {
      uptimeSeconds: Math.floor((now - this.startedAt) / 1000),
      concurrentRequests: this.concurrentRequests,
      requestsPerSecond,
      totalRequests: stats.requests,
      totalErrors: stats.errors,
      avgResponseTimeMs,
      bookingAttempts: stats.bookingAttempts,
      bookingSuccess: stats.bookingSuccess,
      bookingFailures: stats.bookingFailures,
      bookingSuccessRate,
      timestamp: new Date().toISOString(),
    };
  }
}

module.exports = new MetricsService();
