// Average-load test: does the app meet its SLOs under normal traffic?
// Ramp to 50 virtual users (30 browsers, 18 customers, 2 admins), hold for 5 minutes, ramp down.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { rampingVus } from '../src/profiles.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('load');

const USERS = Number(__ENV.USERS || 50);

export const options = {
  scenarios: mixedScenarios(rampingVus([
    { duration: '2m', target: USERS },
    { duration: '5m', target: USERS },
    { duration: '1m', target: 0 },
  ])),
  thresholds: { ...SLO_THRESHOLDS, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
