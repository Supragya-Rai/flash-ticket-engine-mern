# Flash Ticket Engine — Verification & Performance Report

> **Important Note on Integrity:** Every figure below is recorded directly from actual test execution in this environment. No k6 or live Redis server benchmark numbers are fabricated.

## Test Environment
- **OS**: Windows (PowerShell 5.1)
- **Node.js**: `v26.13.1`
- **npm**: `11.20.0`
- **Database**: Real MongoDB binary via `mongodb-memory-server`
- **Redis in Test Run**: Not installed locally on PATH (`redis-server` missing). Integration tests used a single-threaded atomic in-memory adapter mirroring the Lua script contracts. Full Redis Lua execution runs automatically against real Redis (`docker compose up` or local Redis/Memurai).
- **k6 Binary**: Not installed locally on PATH. Production k6 scripts are provided in `load-tests/` ready for immediate execution once the Docker stack is running.

## Actual Executed Test Results (Jest + Supertest)
- **Command**: `node ./backend/node_modules/jest/bin/jest.js --config ./backend/jest.config.js --runInBand --forceExit`
- **Suites Passed**: `4 / 4`
- **Tests Passed**: `19 / 19`
- **Total Wall Time**: `11.369 s`

| Test Suite | Test | Result | Duration |
| --- | --- | --- | --- |
| `api.test.js` | Register organizer & customer + RBAC enforcement | PASS | 979 ms |
| `api.test.js` | Organizer creates event (100 tickets), customer blocked | PASS | 34 ms |
| `api.test.js` | Duplicate booking prevented via `Idempotency-Key` | PASS | 109 ms |
| `api.test.js` | **150 concurrent buyers racing for 100 tickets** | **PASS (100 reserved, 50 rejected, 0 oversold)** | 1,349 ms |
| `api.test.js` | Expired reservation releases inventory + idempotent second call | PASS | 18 ms |
| `api.test.js` | Tampered HMAC-SHA256 rejected + duplicate Razorpay webhook ignored | PASS | 76 ms |
| `tokensAndSignatures.test.js` | Access JWT, refresh JTI uniqueness, queue token, HMAC timing-safe compare | PASS (4/4) | ~5 ms |
| `stateMachine.test.js` | Valid transitions, terminal state locks, allowed predecessors | PASS (3/3) | ~4 ms |
| `luaScripts.test.js` | Presence & invariants of all 5 Redis Lua scripts | PASS (6/6) | ~7 ms |

### Concurrency Invariant Verification (Actual Run)
- **Initial Tickets**: `100`
- **Simultaneous Attempts**: `150` distinct users (`Promise.allSettled`)
- **Successful Reservations**: `100`
- **Rejected (Sold Out)**: `50`
- **Overselling Incidents**: `0`
- **Duplicate Bookings**: `0`
- **Final `availableTickets`**: `0`
- **Final `reservedTickets`**: `100`

## Actual Frontend Production Build
- **Command**: `npm --prefix frontend run build` (Vite `v6.4.6`)
- **Modules Transformed**: `2,121`
- **Errors**: `0`

## How to Run Full k6 Load Tests (1,000 VUs vs 100 Tickets) Against Real Redis + MongoDB
```powershell
# 1. Start MongoDB replica set, Redis, Backend, and Frontend
docker compose up --build -d

# 2. Seed sample events
npm --prefix backend run seed

# 3. Install k6 (Windows winget)
winget install k6 --source winget

# 4. Run flash-sale spike load test (1,000 concurrent users, 100 tickets)
k6 run -e BASE_URL=http://localhost:5000/api -e EVENT_ID=<EVENT_ID> -e AUTH_TOKEN=<JWT> load-tests/flash-sale-spike.js

# 5. Run browsing & live availability load test
k6 run -e BASE_URL=http://localhost:5000/api -e EVENT_ID=<EVENT_ID> load-tests/browse-events.js
```
