-- Atomic ticket reservation Lua script
-- KEYS[1]: event:{eventId}:available
-- KEYS[2]: event:{eventId}:reserved
-- KEYS[3]: event:{eventId}:user:{userId}:count
-- KEYS[4]: reservation:{reservationId}
-- KEYS[5]: reservations:expiry (sorted set)
-- KEYS[6]: idem:reserve:{idempotencyKey}
--
-- ARGV[1]: quantity
-- ARGV[2]: maxPerUser
-- ARGV[3]: reservationId
-- ARGV[4]: userId
-- ARGV[5]: eventId
-- ARGV[6]: ttlSeconds
-- ARGV[7]: nowMs
-- ARGV[8]: expiresAtMs
-- ARGV[9]: idempotencyTtlSeconds
-- ARGV[10]: idempotencyKey

-- 1. Check idempotency key first
local existing = redis.call('GET', KEYS[6])
if existing then
  return cjson.encode({ status = 'DUPLICATE', cached = existing })
end

-- 2. Verify inventory is initialized
local availableRaw = redis.call('GET', KEYS[1])
if not availableRaw then
  return cjson.encode({ status = 'INVENTORY_NOT_INITIALIZED' })
end

local available = tonumber(availableRaw)
local qty = tonumber(ARGV[1])
local maxPerUser = tonumber(ARGV[2])

if qty <= 0 then
  return cjson.encode({ status = 'INVALID_QUANTITY' })
end

-- 3. Check available inventory
if available <= 0 then
  return cjson.encode({ status = 'SOLD_OUT', available = 0 })
end

if available < qty then
  return cjson.encode({ status = 'INSUFFICIENT_INVENTORY', available = available })
end

-- 4. Check per-user ticket limit
local userCountRaw = redis.call('GET', KEYS[3])
local userCount = userCountRaw and tonumber(userCountRaw) or 0
if (userCount + qty) > maxPerUser then
  return cjson.encode({
    status = 'USER_LIMIT_EXCEEDED',
    currentUserCount = userCount,
    maxPerUser = maxPerUser,
    available = available
  })
end

-- 5. Atomically reserve inventory
local newAvailable = redis.call('DECRBY', KEYS[1], qty)
local newReserved = redis.call('INCRBY', KEYS[2], qty)
local newUserCount = redis.call('INCRBY', KEYS[3], qty)

local ttl = tonumber(ARGV[6])
local resData = {
  reservationId = ARGV[3],
  userId = ARGV[4],
  eventId = ARGV[5],
  quantity = tostring(qty),
  status = 'ACTIVE',
  createdAtMs = ARGV[7],
  expiresAtMs = ARGV[8],
  idempotencyKey = ARGV[10]
}

redis.call('HSET', KEYS[4],
  'reservationId', resData.reservationId,
  'userId', resData.userId,
  'eventId', resData.eventId,
  'quantity', resData.quantity,
  'status', resData.status,
  'createdAtMs', resData.createdAtMs,
  'expiresAtMs', resData.expiresAtMs,
  'idempotencyKey', resData.idempotencyKey
)
-- Keep hash slightly longer than TTL so expiry worker can inspect metadata safely
redis.call('EXPIRE', KEYS[4], ttl + 300)

-- Track expiration in sorted set for deterministic worker cleanup
redis.call('ZADD', KEYS[5], tonumber(ARGV[8]), ARGV[3])

local result = cjson.encode({
  status = 'OK',
  reservationId = ARGV[3],
  quantity = qty,
  available = newAvailable,
  reserved = newReserved,
  userCount = newUserCount,
  expiresAtMs = tonumber(ARGV[8])
})

-- Save idempotency record
redis.call('SET', KEYS[6], result, 'EX', tonumber(ARGV[9]))

return result
