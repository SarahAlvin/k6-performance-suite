// The traffic mix shared by every test: three user types as separate k6 scenarios, so each test only
// decides *how much* load (the executor and its stages), never *what* the users do.
import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from './config.js';
import { users } from './journeys/customer.js';

export { browserJourney } from './journeys/browser.js';
export { customerJourney } from './journeys/customer.js';
export { adminJourney } from './journeys/admin.js';

/** Share of virtual users per journey (REQUIREMENTS §4.1). */
export const MIX = { browser: 0.6, customer: 0.35, admin: 0.05 };

/**
 * Builds the three scenarios from one total, e.g. 50 VUs → 30 browsers, 18 customers, 2 admins.
 * `executor(share)` returns the executor settings for that share of the load.
 */
export function mixedScenarios(executor) {
  const tags = { traffic: 'user' }; // what the SLO thresholds measure (see config.js)
  return {
    browsers: { exec: 'browserJourney', tags, ...executor(MIX.browser) },
    customers: { exec: 'customerJourney', tags, ...executor(MIX.customer) },
    admins: { exec: 'adminJourney', tags, ...executor(MIX.admin) },
  };
}

/** Rounds a share of a VU target, keeping at least 1 so every journey always runs. */
export const share = (total, fraction) => Math.max(1, Math.round(total * fraction));

/**
 * Registers the test users once before the test. A 400 means the user already exists (from an earlier
 * run against the same container), which is fine: the customer journey only needs to log in.
 */
export function registerTestUsers() {
  const requests = users.map((u) => [
    'POST',
    `${BASE_URL}/api/users`,
    JSON.stringify({ username: u.username, password: u.password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'register' }, responseCallback: http.expectedStatuses(201, 400) },
  ]);
  const responses = http.batch(requests);
  const ready = responses.filter((r) => r.status === 201 || r.status === 400).length;
  check(null, { 'all test users registered': () => ready === users.length });
  if (ready !== users.length) throw new Error(`Only ${ready}/${users.length} test users could be registered`);
}

/**
 * Per-endpoint latency in the end-of-test summary. k6 only prints tag-filtered sub-metrics that have a
 * threshold, so each gets a threshold that always passes; the real pass/fail rules are the SLOs.
 */
export const ENDPOINTS = ['home', 'quotes', 'doughs', 'tools', 'toppings', 'pizza', 'login', 'rate', 'my-ratings', 'admin-login', 'admin-recommendations'];
export const perEndpointBreakdown = () =>
  Object.fromEntries(ENDPOINTS.map((name) => [`http_req_duration{name:${name}}`, ['max>=0']]));
