// Load shapes. Each test describes its total load once; these helpers split it across the three journeys.
import { share } from './workload.js';

/** Closed model: a number of virtual users following `stages` (targets are totals across all journeys). */
export const rampingVus = (stages) => (fraction) => ({
  executor: 'ramping-vus',
  startVUs: 0,
  stages: stages.map((s) => ({ duration: s.duration, target: s.target === 0 ? 0 : share(s.target, fraction) })),
  gracefulRampDown: '30s',
});

/**
 * Open model: new journeys start at a rate (per second, totals) regardless of how fast the system answers,
 * so a slow system builds a queue instead of quietly slowing the test down. maxVUs caps the generator.
 */
export const rampingArrivalRate = (stages, maxVUs) => (fraction) => ({
  executor: 'ramping-arrival-rate',
  startRate: 1,
  timeUnit: '1s',
  preAllocatedVUs: share(maxVUs / 4, fraction),
  maxVUs: share(maxVUs, fraction),
  stages: stages.map((s) => ({ duration: s.duration, target: Math.max(1, Math.round(s.target * fraction)) })),
});
