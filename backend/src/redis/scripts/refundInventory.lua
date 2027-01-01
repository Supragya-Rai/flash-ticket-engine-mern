-- Atomic inventory restoration on confirmed booking cancellation/refund
-- KEYS[1]: event:{eventId}:available
-- KEYS[2]: event:{eventId}:sold
-- KEYS[3]: event:{eventId}:user:{userId}:count
-- KEYS[4]: event:{eventId}:total
--
-- ARGV[1]: quantity

local qty = tonumber(ARGV[1])
local totalRaw = redis.call('GET', KEYS[4])
local total = totalRaw and tonumber(totalRaw) or nil

local available = tonumber(redis.call('GET', KEYS[1]) or '0')
local newAvailable = available + qty
if total and newAvailable > total then
  newAvailable = total
end
redis.call('SET', KEYS[1], newAvailable)

local sold = tonumber(redis.call('GET', KEYS[2]) or '0')
local newSold = math.max(0, sold - qty)
redis.call('SET', KEYS[2], newSold)

local userCount = tonumber(redis.call('GET', KEYS[3]) or '0')
local newUserCount = math.max(0, userCount - qty)
redis.call('SET', KEYS[3], newUserCount)

return cjson.encode({
  status = 'OK',
  available = newAvailable,
  sold = newSold,
  userCount = newUserCount
})
