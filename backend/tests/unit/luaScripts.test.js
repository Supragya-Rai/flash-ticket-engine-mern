const fs = require('fs');
const path = require('path');

describe('Redis Lua Script Artifacts', () => {
  const scriptsDir = path.join(__dirname, '../../src/redis/scripts');
  const required = [
    'reserveTickets.lua',
    'releaseReservation.lua',
    'confirmReservation.lua',
    'refundInventory.lua',
    'admitQueueBatch.lua',
  ];

  test.each(required)('%s exists and contains atomic Redis operations', (file) => {
    const fullPath = path.join(scriptsDir, file);
    expect(fs.existsSync(fullPath)).toBe(true);
    const content = fs.readFileSync(fullPath, 'utf8');
    expect(content).toContain('redis.call(');
  });

  test('reserveTickets.lua guards idempotency, inventory ceiling, and user quota', () => {
    const lua = fs.readFileSync(path.join(scriptsDir, 'reserveTickets.lua'), 'utf8');
    expect(lua).toContain('DUPLICATE');
    expect(lua).toContain('SOLD_OUT');
    expect(lua).toContain('INSUFFICIENT_INVENTORY');
    expect(lua).toContain('USER_LIMIT_EXCEEDED');
    expect(lua).toContain('DECRBY');
    expect(lua).toContain('ZADD');
  });
});
