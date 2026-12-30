// Shared settings for every test: target URL, service level objectives (SLOs) and a safety guard.

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3333';

/** Any 16-character token is accepted as anonymous (see docs/SUT-API.md). */
export const ANON_TOKEN = 'abcdef0123456789';

/**
 * SLOs from docs/REQUIREMENTS.md §4.3, as k6 thresholds. k6 exits non-zero when one is breached.
 * HTTP thresholds only count requests tagged `traffic:user` (the journeys), so test preparation such as
 * registering users in setup() doesn't count against the SLOs.
 */
export const SLO_THRESHOLDS = {
  'http_req_duration{traffic:user}': ['p(95)<500', 'p(99)<1000'],
  'http_req_failed{traffic:user}': ['rate<0.01'],
  checks: ['rate>0.99'],
  recommendation_duration: ['p(95)<800'],
};

// Load only ever goes to a system we own: this PC, or the QuickPizza service container in CI.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', 'quickpizza'];

/**
 * Refuses to run anything heavier than a smoke test against a non-local target.
 * Load-testing a system you don't own is effectively a denial-of-service attack.
 */
export function assertSafeTarget(testType) {
  const host = BASE_URL.replace(/^https?:\/\//, '').split(/[:/]/)[0];
  if (testType !== 'smoke' && !LOCAL_HOSTS.includes(host)) {
    throw new Error(`Refusing to run a ${testType} test against ${host}: load tests may only target ${LOCAL_HOSTS.join(', ')}.`);
  }
}
