/**
 * k6 Load Test: Flash Sale Traffic Spike
 * Scenario: 1,000 concurrent virtual users racing to book a 100-ticket event.
 *
 * Run:
 *   k6 run -e BASE_URL=http://localhost:5000/api -e EVENT_ID=<id> -e AUTH_TOKEN=<jwt> load-tests/flash-sale-spike.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const reservationSuccess = new Counter('reservation_success');
const reservationSoldOut = new Counter('reservation_sold_out');
const reservationErrors = new Counter('reservation_errors');

export const options = {
  scenarios: {
    flash_spike: {
      executor: 'per-vu-iterations',
      vus: 1000,
      iterations: 1,
      maxDuration: '2m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    reservation_success: ['count<=100'], // Hard oversell invariant
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000/api';
const EVENT_ID = __ENV.EVENT_ID || '';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';

export default function () {
  const idemKey = `k6-${__VU}-${__ITER}-${Date.now()}`;
  const payload = JSON.stringify({
    eventId: EVENT_ID,
    quantity: 1,
    idempotencyKey: idemKey,
  });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${AUTH_TOKEN}`,
    'Idempotency-Key': idemKey,
  };

  const res = http.post(`${BASE_URL}/bookings`, payload, { headers });

  if (res.status === 201) {
    reservationSuccess.add(1);
  } else if (res.status === 409) {
    reservationSoldOut.add(1);
  } else {
    reservationErrors.add(1);
  }

  check(res, {
    'valid status (201 reserved or 409 sold-out/limit)': (r) => r.status === 201 || r.status === 409,
  });

  sleep(0.1);
}
