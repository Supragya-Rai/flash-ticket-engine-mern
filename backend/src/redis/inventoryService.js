const { getRedisClient } = require('../config/redis');
const keys = require('./keys');
const { ensureLuaCommands } = require('./luaLoader');
const logger = require('../config/logger');

/**
 * Manages event inventory counters in Redis.
 * MongoDB remains the durable source of truth; Redis handles ultra-fast atomic operations.
 */
class InventoryRedisService {
  getClient() {
    return ensureLuaCommands(getRedisClient());
  }

  async initializeInventory(eventId, { totalTickets, availableTickets, reservedTickets = 0, soldTickets = 0 }) {
    const client = this.getClient();
    const id = eventId.toString();
    const pipeline = client.pipeline();
    pipeline.set(keys.eventTotal(id), String(totalTickets));
    pipeline.set(keys.eventAvailable(id), String(availableTickets));
    pipeline.set(keys.eventReserved(id), String(reservedTickets));
    pipeline.set(keys.eventSold(id), String(soldTickets));
    await pipeline.exec();
    logger.debug(`Initialized Redis inventory for event ${id}`, {
      totalTickets,
      availableTickets,
      reservedTickets,
      soldTickets,
    });
  }

  async ensureInitialized(event) {
    const client = this.getClient();
    const id = event._id.toString();
    const exists = await client.exists(keys.eventAvailable(id));
    if (!exists) {
      await this.initializeInventory(id, {
        totalTickets: event.totalTickets,
        availableTickets: event.availableTickets,
        reservedTickets: event.reservedTickets || 0,
        soldTickets: event.soldTickets || 0,
      });
    }
  }

  async getSnapshot(eventId) {
    const client = this.getClient();
    const id = eventId.toString();
    const [total, available, reserved, sold] = await client.mget(
      keys.eventTotal(id),
      keys.eventAvailable(id),
      keys.eventReserved(id),
      keys.eventSold(id)
    );
    if (available === null) return null;
    return {
      totalTickets: parseInt(total || '0', 10),
      availableTickets: parseInt(available || '0', 10),
      reservedTickets: parseInt(reserved || '0', 10),
      soldTickets: parseInt(sold || '0', 10),
    };
  }

  async getUserEventCount(eventId, userId) {
    const client = this.getClient();
    const val = await client.get(keys.userEventCount(eventId.toString(), userId.toString()));
    return parseInt(val || '0', 10);
  }

  async setUserEventCount(eventId, userId, count) {
    const client = this.getClient();
    await client.set(keys.userEventCount(eventId.toString(), userId.toString()), String(Math.max(0, count)));
  }

  async restoreAfterRefund(eventId, userId, quantity) {
    const client = this.getClient();
    const id = eventId.toString();
    const raw = await client.refundInventory(
      keys.eventAvailable(id),
      keys.eventSold(id),
      keys.userEventCount(id, userId.toString()),
      keys.eventTotal(id),
      String(quantity)
    );
    return JSON.parse(raw);
  }

  async deleteEventInventory(eventId) {
    const client = this.getClient();
    const id = eventId.toString();
    await client.del(
      keys.eventTotal(id),
      keys.eventAvailable(id),
      keys.eventReserved(id),
      keys.eventSold(id)
    );
  }
}

module.exports = new InventoryRedisService();
