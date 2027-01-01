# ⚡ Flash Ticket Engine

**Advanced MERN-Based High-Concurrency Ticket Booking Platform** engineered to handle flash-sale traffic spikes without overselling tickets, creating duplicate bookings, or corrupting inventory.

---

## 🎯 Problem Statement
Traditional CRUD ticketing systems use a non-atomic `read -> check -> write` flow. When hundreds or thousands of buyers rush a limited ticket drop simultaneously, race conditions cause **overselling**, **negative inventory**, **duplicate bookings**, and **stuck holds** from abandoned checkouts.

**Flash Ticket Engine** solves this with:
- **Atomic Redis Lua scripts** for single-step reservation, release, confirmation, refund restoration, and fair queue batch admission.
- **5-minute temporary holds** with deterministic **BullMQ expiration workers** + ZSet sweep fallback.
- **Idempotency keys** on booking requests and **`SET NX` + DB tracking** on Razorpay webhooks.
- **MongoDB transactions** (replica set) with conditional atomic updates and compensating Redis rollbacks.
- **Backend-only HMAC-SHA256 Razorpay verification** (never trusting frontend payment flags).
- **Virtual Waiting Room** using Redis sorted sets and signed JWT admission tokens.
- **Real-time Socket.IO** live availability broadcasts, sold-out alerts, and admin telemetry.

---

## 🛠️ Tech Stack
| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, JavaScript, Tailwind CSS (dark/light mode), React Router v7, Axios (refresh queue), Socket.IO Client, Recharts, Lucide Icons |
| **Backend** | Node.js, Express, MongoDB (Mongoose 8), Redis (`ioredis` + Lua), BullMQ, Socket.IO (+ Redis Adapter option), JWT + Refresh rotation, bcryptjs, Zod, Helmet, PDFKit, Winston |
| **Payments** | Razorpay Test Mode (Orders API, HMAC-SHA256 signature verification, Raw-body webhooks, Refunds) |
| **Testing** | Jest, Supertest, `mongodb-memory-server`, k6 load test scripts |
| **DevOps** | Docker, Docker Compose (MongoDB Replica Set + Redis AOF + Backend + Nginx Frontend) |

---

## 🏗️ Architecture

```text
React + Vite Client  <── REST (JWT + Idempotency-Key) ──>  Express API Server
       ^                                                      │        │
       └────────────── Socket.IO (Live Inventory) ────────────┤        ├──> Redis (Lua Atomic Scripts, Holds, Cache, Rate Limit, Waiting Room)
                                                              │        ├──> MongoDB (Users, Events, Bookings, Payments, Reservations, Queue, Notifications, AuditLogs)
                                                              └──> BullMQ Workers (Expiry, Notifications, Waiting Room Admission, Reconciliation)
```

---

## 📂 Project Structure

```text
├── backend/
│   ├── src/
│   │   ├── config/          # env, db (tx helper), redis, logger
│   │   ├── controllers/     # thin HTTP handlers
│   │   ├── middleware/      # auth, RBAC, validate (Zod), rateLimit, telemetry, waitingRoom, errorHandler
│   │   ├── models/          # 8 Mongoose schemas with indexes
│   │   ├── queues/          # BullMQ queue manager
│   │   ├── redis/
│   │   │   ├── scripts/     # 5 atomic Lua scripts
│   │   │   └── *.js         # modular inventory, reservation, cache, rateLimit, queue, metrics services
│   │   ├── routes/          # 10 REST route groups
│   │   ├── services/        # core business logic & booking engine
│   │   ├── sockets/         # Socket.IO server (optional Redis adapter)
│   │   ├── utils/           # ApiError, response helpers, stateMachine, tokens, PDF generator, seed
│   │   ├── validators/      # Zod request schemas
│   │   └── workers/         # BullMQ background workers + sweep intervals
│   ├── tests/               # unit & integration/concurrency Jest tests
│   └── Dockerfile
├── frontend/
│   └── src/
│       ├── components/      # Navbar, Footer, EventCard, CountdownTimer, Skeletons, ProtectedRoute
│       ├── context/         # AuthContext, ThemeContext, ToastContext, SocketContext
│       ├── layouts/         # MainLayout
│       ├── pages/           # All 14 functional pages
│       ├── routes/          # AppRoutes
│       ├── services/        # Axios instance with silent refresh token rotation
│       └── utils/           # formatters, countdowns, idempotency key helper
├── load-tests/              # k6 scripts (flash-sale-spike.js, browse-events.js)
├── docs/
│   ├── FlashTicketEngine.postman_collection.json
│   ├── REDIS_AND_CONCURRENCY.md
│   └── PERFORMANCE_REPORT.md
└── docker-compose.yml
```

---

## 🗄️ Database Models (8 Collections)
1. `User` — unique email, bcrypt password hash, roles (`customer`, `organizer`, `admin`), refresh session hashes, reset tokens, status (`active`/`suspended`).
2. `Event` — full text search index, category/city/date/price indexes, flash sale window, `maxTicketsPerUser`, mirrored inventory counters, waiting room settings.
3. `Reservation` — unique `reservationId`, unique `idempotencyKey`, expiry index, lifecycle status (`ACTIVE`, `CONFIRMED`, `EXPIRED`, `RELEASED`).
4. `Booking` — unique `bookingCode`, unique `idempotencyKey`, strict state machine (`PENDING`, `AWAITING_PAYMENT`, `CONFIRMED`, `EXPIRED`, `FAILED`, `CANCELLED`, `REFUNDED`), full `stateHistory` audit trail.
5. `Payment` — Razorpay order/payment/refund IDs, status (`PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`), `processedWebhookEvents` for deduplication.
6. `QueueEntry` — virtual waiting room audit & admission records.
7. `Notification` — real-time + persisted user notifications.
8. `AuditLog` — security and admin operational audit trail.

---

## 🔌 API Route Groups
- `/api/auth` — `register`, `login`, `refresh`, `logout`, `me`, `forgot-password`, `reset-password`
- `/api/users` — `profile` (GET/PATCH)
- `/api/events` — CRUD, `publish`/`unpublish`, `upcoming`, `trending`, `cities`, `my-events`, `:id/availability`
- `/api/bookings` — atomic reserve+create (`Idempotency-Key`), `my`, `:id`, `:id/cancel`, `:id/ticket` (PDF)
- `/api/reservations` — direct reserve, `my`, `:reservationId`, `:reservationId/release`
- `/api/payments` — `create-order`, `verify` (HMAC-SHA256), `webhook` (raw body idempotent), `:id/refund`, `history`
- `/api/queue` — `:eventId/join`, `:eventId/status`, `:eventId/leave`, `:eventId/stats`, `:eventId/admit`
- `/api/notifications` — list, mark read, mark all read
- `/api/admin` — users/events/bookings/payments management, suspend, `audit-logs`, `reconcile`, `metrics`
- `/api/analytics` — `organizer`, `admin/overview`, `admin/timeseries`, `admin/categories`, `admin/performance`
- `/health` — MongoDB & Redis readiness check

---

## 🚀 Quick Start (Docker Compose — Recommended)

```powershell
# 1. Copy env templates (add Razorpay test keys if testing live checkout)
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env

# 2. Launch MongoDB replica set, Redis AOF, Backend API, and Nginx Frontend
docker compose up --build -d

# 3. Seed demo users and events
docker compose exec backend node src/utils/seed.js
```
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000/api
- **Health Check**: http://localhost:5000/health

### Local Development (Windows / VS Code)
1. Start MongoDB (`mongod.exe`) and Redis (`redis-server` via Docker, WSL2, or Memurai).
2. Configure `backend/.env` from `backend/.env.example`.
3. Install & run:
   ```powershell
   npm --prefix backend run seed
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```
4. **Demo Credentials** (password: `Password@123`):
   - Admin: `admin@flashticket.dev`
   - Organizer: `organizer@flashticket.dev`
   - Customer: `customer@flashticket.dev`

> **Windows Note:** `package.json` scripts invoke Vite/Jest/Nodemon directly with `node ./node_modules/...` so they work cleanly even when the workspace path contains an `&` character.

---

## 🧪 Testing & Verification
```powershell
# Unit + Integration + Concurrency Jest Suite
npm --prefix backend test

# Frontend Production Build
npm --prefix frontend run build

# k6 Flash-Sale Load Test (1,000 concurrent VUs vs 100 tickets)
k6 run -e BASE_URL=http://localhost:5000/api -e EVENT_ID=<id> -e AUTH_TOKEN=<jwt> load-tests/flash-sale-spike.js
```

See [docs/PERFORMANCE_REPORT.md](docs/PERFORMANCE_REPORT.md) for actual verified test results and [docs/REDIS_AND_CONCURRENCY.md](docs/REDIS_AND_CONCURRENCY.md) for deep technical details on Lua scripts and recovery.
