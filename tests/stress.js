// Stress test: how does the app behave above normal traffic?
// Steps of 1x, 2x and 3x the average load (50 / 100 / 150 virtual users), 3 minutes each, then down.
// Watching *where* the SLOs start failing matters more here than a pass/fail verdict.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { rampingVus } from '../src/profiles.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('stress');

const BASE = Number(__ENV.USERS || 50);

export const options = {
  scenarios: mixedScenarios(rampingVus([
    { duration: '1m', target: BASE },
    { duration: '3m', target: BASE },
    { duration: '1m', target: BASE * 2 },
    { duration: '3m', target: BASE * 2 },
    { duration: '1m', target: BASE * 3 },
    { duration: '3m', target: BASE * 3 },
    { duration: '2m', target: 0 },
  ])),
  thresholds: { ...SLO_THRESHOLDS, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
