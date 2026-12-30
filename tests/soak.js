// Soak test (short): does anything creep over time at normal load, such as memory or latency?
// Average load (50 virtual users) held for 30 minutes (SOAK_DURATION to change it).
// Compare the first and last 5 minutes in Grafana: latency and memory should be flat.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { rampingVus } from '../src/profiles.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('soak');

const USERS = Number(__ENV.USERS || 50);

export const options = {
  scenarios: mixedScenarios(rampingVus([
    { duration: '2m', target: USERS },
    { duration: __ENV.SOAK_DURATION || '30m', target: USERS },
    { duration: '1m', target: 0 },
  ])),
  thresholds: { ...SLO_THRESHOLDS, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
