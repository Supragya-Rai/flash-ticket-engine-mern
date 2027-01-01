const { getRedisClient } = require('../config/redis');
const env = require('../config/env');
const keys = require('./keys');
const { ensureLuaCommands } = require('./luaLoader');

class QueueRedisService {
  getClient() {
    return ensureLuaCommands(getRedisClient());
  }

  async joinQueue(eventId, userId) {
    const client = this.getClient();
    const eId = eventId.toString();
    const uId = userId.toString();
    const nowMs = Date.now();

    // Check if already admitted and not expired
    const admittedExpiry = await client.zscore(keys.queueAdmitted(eId), uId);
    if (admittedExpiry && Number(admittedExpiry) > nowMs) {
      return { status: 'ADMITTED', expiresAtMs: Number(admittedExpiry), position: 0 };
    }

    // Check if already waiting
    const existingScore = await client.zscore(keys.queueWaiting(eId), uId);
    if (!existingScore) {
      await client.zadd(keys.queueWaiting(eId), nowMs, uId);
      await client.sadd(keys.queueActiveEvents(), eId);
    }

    const rank = await client.zrank(keys.queueWaiting(eId), uId);
    const totalWaiting = await client.zcard(keys.queueWaiting(eId));
    return {
      status: 'WAITING',
      position: rank !== null ? rank + 1 : 1,
      totalWaiting,
      joinedAtMs: existingScore ? Number(existingScore) : nowMs,
    };
  }

  async getStatus(eventId, userId) {
    const client = this.getClient();
    const eId = eventId.toString();
    const uId = userId.toString();
    const nowMs = Date.now();

    const admittedExpiry = await client.zscore(keys.queueAdmitted(eId), uId);
    if (admittedExpiry && Number(admittedExpiry) > nowMs) {
      const meta = await client.hgetall(keys.queueMeta(eId, uId));
      return {
        status: 'ADMITTED',
        position: 0,
        expiresAtMs: Number(admittedExpiry),
        admissionToken: meta.admissionToken || null,
        totalWaiting: await client.zcard(keys.queueWaiting(eId)),
        activeAdmitted: await client.zcard(keys.queueAdmitted(eId)),
      };
    }

    const rank = await client.zrank(keys.queueWaiting(eId), uId);
    const totalWaiting = await client.zcard(keys.queueWaiting(eId));
    const activeAdmitted = await client.zcard(keys.queueAdmitted(eId));
    if (rank === null) {
      return {
        status: 'NOT_IN_QUEUE',
        position: null,
        totalWaiting,
        activeAdmitted,
      };
    }

    return {
      status: 'WAITING',
      position: rank + 1,
      totalWaiting,
      activeAdmitted,
    };
  }

  async leaveQueue(eventId, userId) {
    const client = this.getClient();
    const eId = eventId.toString();
    const uId = userId.toString();
    await client.zrem(keys.queueWaiting(eId), uId);
    await client.zrem(keys.queueAdmitted(eId), uId);
    await client.del(keys.queueMeta(eId, uId));
  }

  async admitBatch(eventId, batchSize = env.waitingRoom.batchSize, capacity = env.waitingRoom.capacity) {
    const client = this.getClient();
    const eId = eventId.toString();
    const nowMs = Date.now();
    const expiresAtMs = nowMs + env.waitingRoom.admissionTtlSeconds * 1000;
    const admittedUsers = await client.admitQueueBatch(
      keys.queueWaiting(eId),
      keys.queueAdmitted(eId),
      String(batchSize),
      String(capacity),
      String(nowMs),
      String(expiresAtMs)
    );
    return { admittedUsers, expiresAtMs };
  }

  async storeAdmissionMeta(eventId, userId, admissionToken, expiresAtMs) {
    const client = this.getClient();
    const metaKey = keys.queueMeta(eventId.toString(), userId.toString());
    await client.hset(metaKey, 'admissionToken', admissionToken, 'expiresAtMs', String(expiresAtMs));
    await client.expire(metaKey, env.waitingRoom.admissionTtlSeconds + 60);
  }

  async isAdmitted(eventId, userId) {
    const client = this.getClient();
    const score = await client.zscore(keys.queueAdmitted(eventId.toString()), userId.toString());
    return Boolean(score && Number(score) > Date.now());
  }

  async getActiveEventIds() {
    return this.getClient().smembers(keys.queueActiveEvents());
  }

  async getQueueStats(eventId) {
    const client = this.getClient();
    const eId = eventId.toString();
    await client.zremrangebyscore(keys.queueAdmitted(eId), '-inf', Date.now());
    const [waiting, admitted] = await Promise.all([
      client.zcard(keys.queueWaiting(eId)),
      client.zcard(keys.queueAdmitted(eId)),
    ]);
    return { waiting, admitted };
  }
}

module.exports = new QueueRedisService();
