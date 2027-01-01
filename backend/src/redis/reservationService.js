const { getRedisClient } = require('../config/redis');
const env = require('../config/env');
const keys = require('./keys');
const { ensureLuaCommands } = require('./luaLoader');

/**
 * Atomic reservation lifecycle operations powered by Redis Lua scripts.
 */
class ReservationRedisService {
  getClient() {
    return ensureLuaCommands(getRedisClient());
  }

  async reserveAtomic({
    eventId,
    userId,
    reservationId,
    quantity,
    maxPerUser,
    idempotencyKey,
    ttlSeconds = env.reservation.ttlSeconds,
  }) {
    const client = this.getClient();
    const eId = eventId.toString();
    const uId = userId.toString();
    const nowMs = Date.now();
    const expiresAtMs = nowMs + ttlSeconds * 1000;

    const raw = await client.reserveTickets(
      keys.eventAvailable(eId),
      keys.eventReserved(eId),
      keys.userEventCount(eId, uId),
      keys.reservation(reservationId),
      keys.reservationsExpiry(),
      keys.idemReserve(idempotencyKey),
      String(quantity),
      String(maxPerUser),
      reservationId,
      uId,
      eId,
      String(ttlSeconds),
      String(nowMs),
      String(expiresAtMs),
      String(env.reservation.idempotencyTtlSeconds),
      idempotencyKey
    );

    const parsed = JSON.parse(raw);
    if (parsed.status === 'DUPLICATE' && parsed.cached) {
      return {
        status: 'DUPLICATE',
        cachedResult: JSON.parse(parsed.cached),
      };
    }
    return parsed;
  }

  async releaseAtomic({ eventId, userId, reservationId, fallbackQty = 0, reason = 'RELEASED' }) {
    const client = this.getClient();
    const eId = eventId.toString();
    const uId = userId.toString();
    const raw = await client.releaseReservation(
      keys.eventAvailable(eId),
      keys.eventReserved(eId),
      keys.userEventCount(eId, uId),
      keys.reservation(reservationId),
      keys.reservationsExpiry(),
      keys.eventTotal(eId),
      reservationId,
      String(fallbackQty),
      reason,
      String(Date.now())
    );
    return JSON.parse(raw);
  }

  async confirmAtomic({ eventId, reservationId, fallbackQty = 0 }) {
    const client = this.getClient();
    const eId = eventId.toString();
    const raw = await client.confirmReservation(
      keys.eventReserved(eId),
      keys.eventSold(eId),
      keys.reservation(reservationId),
      keys.reservationsExpiry(),
      reservationId,
      String(fallbackQty),
      String(Date.now())
    );
    return JSON.parse(raw);
  }

  async getReservation(reservationId) {
    const client = this.getClient();
    const data = await client.hgetall(keys.reservation(reservationId));
    return Object.keys(data).length ? data : null;
  }

  async getExpiredReservationIds(nowMs = Date.now(), limit = 100) {
    const client = this.getClient();
    return client.zrangebyscore(keys.reservationsExpiry(), '-inf', nowMs, 'LIMIT', 0, limit);
  }

  async markWebhookProcessed(eventId, ttlSeconds = 604800) {
    const client = this.getClient();
    // SET NX returns 'OK' only the very first time this event ID is seen
    const res = await client.set(keys.idemWebhook(eventId), '1', 'EX', ttlSeconds, 'NX');
    return res === 'OK';
  }
}

module.exports = new ReservationRedisService();
