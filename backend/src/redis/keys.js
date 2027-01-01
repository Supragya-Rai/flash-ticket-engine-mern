const env = require('../config/env');

const p = env.redisKeyPrefix;

const keys = {
  eventAvailable: (eventId) => `${p}event:${eventId}:available`,
  eventReserved: (eventId) => `${p}event:${eventId}:reserved`,
  eventSold: (eventId) => `${p}event:${eventId}:sold`,
  eventTotal: (eventId) => `${p}event:${eventId}:total`,
  userEventCount: (eventId, userId) => `${p}event:${eventId}:user:${userId}:count`,

  reservation: (reservationId) => `${p}reservation:${reservationId}`,
  reservationsExpiry: () => `${p}reservations:expiry`,

  idemReserve: (key) => `${p}idem:reserve:${key}`,
  idemWebhook: (eventId) => `${p}idem:webhook:${eventId}`,

  cacheEvent: (eventId) => `${p}cache:events:detail:${eventId}`,
  cacheEventList: (hash) => `${p}cache:events:list:${hash}`,
  cacheEventListPattern: () => `${p}cache:events:*`,

  rateLimit: (scope, id) => `${p}rl:${scope}:${id}`,
  refreshSession: (jti) => `${p}session:refresh:${jti}`,

  queueWaiting: (eventId) => `${p}queue:${eventId}:waiting`,
  queueAdmitted: (eventId) => `${p}queue:${eventId}:admitted`,
  queueMeta: (eventId, userId) => `${p}queue:${eventId}:meta:${userId}`,
  queueActiveEvents: () => `${p}queue:active-events`,

  metricsRequests: () => `${p}metrics:requests`,
  metricsErrors: () => `${p}metrics:errors`,
  metricsLatencySum: () => `${p}metrics:latency:sum`,
  metricsLatencyCount: () => `${p}metrics:latency:count`,
  metricsConcurrent: () => `${p}metrics:concurrent`,
  metricsBookingAttempts: () => `${p}metrics:booking:attempts`,
  metricsBookingSuccess: () => `${p}metrics:booking:success`,
  metricsBookingFailures: () => `${p}metrics:booking:failures`,
};

module.exports = keys;
