-- Atomic reservation confirmation Lua script
-- KEYS[1]: event:{eventId}:reserved
-- KEYS[2]: event:{eventId}:sold
-- KEYS[3]: reservation:{reservationId}
-- KEYS[4]: reservations:expiry
--
-- ARGV[1]: reservationId
-- ARGV[2]: fallbackQty
-- ARGV[3]: nowMs

local currentStatus = redis.call('HGET', KEYS[3], 'status')

if currentStatus == 'CONFIRMED' then
  return cjson.encode({ status = 'ALREADY_CONFIRMED' })
end

if currentStatus == 'EXPIRED' or currentStatus == 'RELEASED' then
  return cjson.encode({ status = 'RESERVATION_NOT_ACTIVE', currentStatus = currentStatus })
end

local qty = tonumber(redis.call('HGET', KEYS[3], 'quantity') or ARGV[2] or '0')
local reserved = tonumber(redis.call('GET', KEYS[1]) or '0')
local newReserved = math.max(0, reserved - qty)
redis.call('SET', KEYS[1], newReserved)

local newSold = redis.call('INCRBY', KEYS[2], qty)

redis.call('HSET', KEYS[3], 'status', 'CONFIRMED', 'confirmedAtMs', ARGV[3])
redis.call('EXPIRE', KEYS[3], 3600)
redis.call('ZREM', KEYS[4], ARGV[1])

return cjson.encode({
  status = 'OK',
  confirmedQty = qty,
  reserved = newReserved,
  sold = newSold
})
