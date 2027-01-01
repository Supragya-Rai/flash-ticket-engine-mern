# Redis Key Structure & Concurrency Architecture

## Why Redis Lua Scripts?
A naive `GET available -> if (available >= qty) -> SET available - qty` sequence suffers from **TOCTOU (Time-of-Check to Time-of-Use)** race conditions when hundreds of requests hit the API simultaneously.

Redis executes every Lua script **atomically on its single-threaded command loop**. No other client command can interleave while `reserveTickets.lua` runs.

## Scripts in `backend/src/redis/scripts/`
1. `reserveTickets.lua` — Checks idempotency key, verifies inventory exists and `available >= qty`, enforces `userCount + qty <= maxPerUser`, decrements `available`, increments `reserved` & `userCount`, creates reservation hash with TTL, inserts into `reservations:expiry` sorted set, and caches idempotency response.
2. `releaseReservation.lua` — Idempotently releases an `ACTIVE` hold (never double-releases `RELEASED`, `EXPIRED`, or `CONFIRMED`), clamps restored `available <= total`, decrements `reserved` & `userCount`.
3. `confirmReservation.lua` — Atomically moves quantity from `reserved` → `sold` and marks status `CONFIRMED` so the expiry worker can never race and release paid tickets.
4. `refundInventory.lua` — Restores confirmed ticket inventory on cancellation/refund within `[0, total]` bounds.
5. `admitQueueBatch.lua` — Fair FIFO batch admission from `queue:{eventId}:waiting` sorted set into `queue:{eventId}:admitted` sorted set after pruning expired admissions.

## Key Schema & Expiration Strategy
| Key Pattern | Type | Expiration | Notes |
| --- | --- | --- | --- |
| `fte:event:{eventId}:total` | String | Persistent | Event capacity ceiling |
| `fte:event:{eventId}:available` | String | Persistent | Remaining purchasable count |
| `fte:event:{eventId}:reserved` | String | Persistent | Active temporary holds |
| `fte:event:{eventId}:sold` | String | Persistent | Permanently confirmed tickets |
| `fte:event:{eventId}:user:{userId}:count` | String | Persistent | Enforces `maxTicketsPerUser` |
| `fte:reservation:{resId}` | Hash | `TTL + 300s` | Snapshot retained briefly for expiry worker |
| `fte:reservations:expiry` | ZSet | Worker-pruned | Score = expiry Unix ms |
| `fte:idem:reserve:{key}` | String | `86400s` | Cached reservation result for retries |
| `fte:idem:webhook:{eventId}` | String | `604800s` | `SET NX` webhook deduplication |
| `fte:cache:events:*` | String | `20s–30s` | Read-through event cache (invalidated on write) |
| `fte:rl:{scope}:{id}` | String | Window sec | Fixed-window rate limiter |
| `fte:session:refresh:{jti}` | String | `7d` | Active refresh token sessions |
| `fte:queue:{eventId}:waiting` | ZSet | Worker-pruned | Score = enqueue timestamp ms |
| `fte:queue:{eventId}:admitted` | ZSet | Worker-pruned | Score = admission expiry timestamp ms |
| `fte:queue:{eventId}:meta:{userId}` | Hash | `TTL + 60s` | Admission token metadata |

## Failure Recovery
- **Redis succeeds, MongoDB fails**: Immediate compensating call to `releaseReservation.lua`.
- **Server restarts before delayed BullMQ job runs**: Periodic sweep scans `fte:reservations:expiry` ZSet and MongoDB `Reservation` documents with `expiresAt <= now`.
- **Drift between Redis and MongoDB**: Reconciliation service (`POST /api/admin/reconcile` & periodic BullMQ worker) recomputes `sold` and active `reserved` counts from MongoDB and resets Redis counters.
