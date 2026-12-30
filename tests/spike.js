// Spike test: does the app survive a sudden surge, and does it recover afterwards?
// 10 users, then 300 within 10 seconds, hold 1 minute, drop back to 10 and watch recovery for 2 minutes.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { rampingVus } from '../src/profiles.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('spike');

const PEAK = Number(__ENV.PEAK || 300);

export const options = {
  scenarios: mixedScenarios(rampingVus([
    { duration: '30s', target: 10 },
    { duration: '1m', target: 10 },
    { duration: '10s', target: PEAK }, // the spike
    { duration: '1m', target: PEAK },
    { duration: '10s', target: 10 },
    { duration: '2m', target: 10 }, // recovery: latency should return to the pre-spike level
    { duration: '10s', target: 0 },
  ])),
  thresholds: { ...SLO_THRESHOLDS, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
