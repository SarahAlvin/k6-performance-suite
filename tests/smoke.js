// Smoke test: do all three user journeys work, with the SLO thresholds switched on?
// 1 virtual user per journey for 1 minute. Run before any heavier test, and in CI on every push.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('smoke');

export const options = {
  scenarios: mixedScenarios(() => ({ executor: 'constant-vus', vus: 1, duration: '1m' })),
  thresholds: { ...SLO_THRESHOLDS, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
