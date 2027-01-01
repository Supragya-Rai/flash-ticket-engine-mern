/**
 * k6 Load Test: Event Browsing, Details & Availability Polling
 *
 * Run:
 *   k6 run -e BASE_URL=http://localhost:5000/api -e EVENT_ID=<id> load-tests/browse-events.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '20s', target: 50 },
    { duration: '40s', target: 200 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(50)<150', 'p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000/api';
const EVENT_ID = __ENV.EVENT_ID || '';

export default function () {
  const listRes = http.get(`${BASE_URL}/events?page=1&limit=12`);
  check(listRes, {
    'list events 200': (r) => r.status === 200,
  });

  if (EVENT_ID) {
    const detailRes = http.get(`${BASE_URL}/events/${EVENT_ID}`);
    check(detailRes, { 'event detail 200': (r) => r.status === 200 });

    const availRes = http.get(`${BASE_URL}/events/${EVENT_ID}/availability`);
    check(availRes, { 'availability 200': (r) => r.status === 200 });
  }

  sleep(0.5);
}
