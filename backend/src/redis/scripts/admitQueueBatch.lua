-- Atomic fair batch admission for the virtual waiting room
-- KEYS[1]: queue:{eventId}:waiting (ZSet: score = joinedAtMs, member = userId)
-- KEYS[2]: queue:{eventId}:admitted (ZSet: score = expiresAtMs, member = userId)
--
-- ARGV[1]: batchSize
-- ARGV[2]: capacity
-- ARGV[3]: nowMs
-- ARGV[4]: admissionExpiresAtMs

local nowMs = tonumber(ARGV[3])
local capacity = tonumber(ARGV[2])
local batchSize = tonumber(ARGV[1])
local expiresAtMs = tonumber(ARGV[4])

-- First purge expired admitted entries
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', nowMs)

local currentAdmitted = redis.call('ZCARD', KEYS[2])
local slotsAvailable = capacity - currentAdmitted
if slotsAvailable <= 0 then
  return {}
end

local toAdmit = math.min(batchSize, slotsAvailable)
local users = redis.call('ZRANGE', KEYS[1], 0, toAdmit - 1)
local admitted = {}

for i, userId in ipairs(users) do
  redis.call('ZREM', KEYS[1], userId)
  redis.call('ZADD', KEYS[2], expiresAtMs, userId)
  table.insert(admitted, userId)
end

return admitted
