-- Atomic reservation release / expiration Lua script
-- KEYS[1]: event:{eventId}:available
-- KEYS[2]: event:{eventId}:reserved
-- KEYS[3]: event:{eventId}:user:{userId}:count
-- KEYS[4]: reservation:{reservationId}
-- KEYS[5]: reservations:expiry
-- KEYS[6]: event:{eventId}:total
--
-- ARGV[1]: reservationId
-- ARGV[2]: fallbackQty
-- ARGV[3]: newStatus (RELEASED or EXPIRED)
-- ARGV[4]: nowMs

local currentStatus = redis.call('HGET', KEYS[4], 'status')

-- Only release if ACTIVE (prevents double-release!)
if currentStatus == 'RELEASED' or currentStatus == 'EXPIRED' or currentStatus == 'CONFIRMED' then
  local avail = tonumber(redis.call('GET', KEYS[1]) or '0')
  return cjson.encode({ status = 'ALREADY_PROCESSED', currentStatus = currentStatus, available = avail })
end

local qty = tonumber(redis.call('HGET', KEYS[4], 'quantity') or ARGV[2] or '0')
if qty <= 0 then
  redis.call('ZREM', KEYS[5], ARGV[1])
  return cjson.encode({ status = 'NO_QUANTITY' })
end

local totalRaw = redis.call('GET', KEYS[6])
local total = totalRaw and tonumber(totalRaw) or nil

local avail = tonumber(redis.call('GET', KEYS[1]) or '0')
local newAvailable = avail + qty
if total and newAvailable > total then
  newAvailable = total
end
redis.call('SET', KEYS[1], newAvailable)

local reserved = tonumber(redis.call('GET', KEYS[2]) or '0')
local newReserved = math.max(0, reserved - qty)
redis.call('SET', KEYS[2], newReserved)

local userCount = tonumber(redis.call('GET', KEYS[3]) or '0')
local newUserCount = math.max(0, userCount - qty)
redis.call('SET', KEYS[3], newUserCount)

redis.call('HSET', KEYS[4], 'status', ARGV[3], 'releasedAtMs', ARGV[4])
redis.call('EXPIRE', KEYS[4], 600)
redis.call('ZREM', KEYS[5], ARGV[1])

return cjson.encode({
  status = 'OK',
  releasedQty = qty,
  newStatus = ARGV[3],
  available = newAvailable,
  reserved = newReserved,
  userCount = newUserCount
})
