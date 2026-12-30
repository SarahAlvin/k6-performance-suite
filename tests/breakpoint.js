// Breakpoint test: what is the most traffic the app can take while still meeting its SLOs?
// Open model: new user journeys start at a steadily rising rate (up to MAX_RATE per second over 10 minutes),
// whatever the response times. The test stops itself 30 s after an SLO is breached; the rate at that
// moment, read from Grafana, is the breaking point.
import { SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';
import { rampingArrivalRate } from '../src/profiles.js';
import { mixedScenarios, perEndpointBreakdown, registerTestUsers } from '../src/workload.js';

export { adminJourney, browserJourney, customerJourney } from '../src/workload.js';

assertSafeTarget('breakpoint');

const MAX_RATE = Number(__ENV.MAX_RATE || 300);

/** The SLO thresholds, but aborting the test once breached (after 30 s, so one slow moment doesn't end it). */
const abortWhenBreached = Object.fromEntries(
  Object.entries(SLO_THRESHOLDS).map(([metric, rules]) => [
    metric,
    rules.map((threshold) => ({ threshold, abortOnFail: true, delayAbortEval: '30s' })),
  ]),
);

export const options = {
  scenarios: mixedScenarios(rampingArrivalRate([{ duration: '10m', target: MAX_RATE }], 3000)),
  thresholds: { ...abortWhenBreached, ...perEndpointBreakdown() },
};

export function setup() {
  registerTestUsers();
}
