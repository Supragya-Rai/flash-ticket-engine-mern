const fs = require('fs');
const path = require('path');

const SCRIPTS_DIR = path.join(__dirname, 'scripts');

const SCRIPT_DEFINITIONS = {
  reserveTickets: { file: 'reserveTickets.lua', numberOfKeys: 6 },
  releaseReservation: { file: 'releaseReservation.lua', numberOfKeys: 6 },
  confirmReservation: { file: 'confirmReservation.lua', numberOfKeys: 4 },
  refundInventory: { file: 'refundInventory.lua', numberOfKeys: 4 },
  admitQueueBatch: { file: 'admitQueueBatch.lua', numberOfKeys: 2 },
};

const scriptContents = {};
const registeredClients = new WeakSet();

function loadScriptsFromDisk() {
  for (const [name, def] of Object.entries(SCRIPT_DEFINITIONS)) {
    if (!scriptContents[name]) {
      scriptContents[name] = fs.readFileSync(path.join(SCRIPTS_DIR, def.file), 'utf8');
    }
  }
}

/**
 * Registers Lua commands on an ioredis client using defineCommand (EVALSHA with auto EVAL fallback).
 */
function ensureLuaCommands(redisClient) {
  if (registeredClients.has(redisClient)) return redisClient;
  loadScriptsFromDisk();
  for (const [name, def] of Object.entries(SCRIPT_DEFINITIONS)) {
    if (typeof redisClient[name] !== 'function') {
      redisClient.defineCommand(name, {
        numberOfKeys: def.numberOfKeys,
        lua: scriptContents[name],
      });
    }
  }
  registeredClients.add(redisClient);
  return redisClient;
}

module.exports = { ensureLuaCommands, SCRIPT_DEFINITIONS };
