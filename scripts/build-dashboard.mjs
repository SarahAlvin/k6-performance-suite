// Generates the Grafana dashboard:  node scripts/build-dashboard.mjs grafana/dashboards/k6-load-test.json
// Kept as code so the panels stay consistent; Grafana loads the generated JSON at startup.
import { writeFileSync } from 'node:fs';

const ds = { type: 'prometheus', uid: 'prometheus' };
const RUN = 'testid=~"$testid"';
const USER = `${RUN}, traffic="user"`;
const QP = 'container_label_com_docker_compose_service="quickpizza"';
let id = 0;

const target = (expr, legendFormat = '', refId = 'A') => ({ datasource: ds, expr, legendFormat, refId, range: true });

const stat = (title, x, y, expr, unit, thresholds, description) => ({
  id: ++id, type: 'stat', title, description, datasource: ds,
  gridPos: { h: 4, w: 6, x, y },
  targets: [target(expr)],
  options: { reduceOptions: { calcs: ['lastNotNull'], fields: '', values: false }, colorMode: 'background', graphMode: 'area', textMode: 'value' },
  fieldConfig: {
    defaults: { unit, decimals: unit === 'percentunit' ? 2 : undefined,
      thresholds: { mode: 'absolute', steps: thresholds } },
    overrides: [],
  },
});

const series = (title, x, y, w, targets, unit, extra = {}) => ({
  id: ++id, type: 'timeseries', title, description: extra.description, datasource: ds,
  gridPos: { h: 8, w, x, y },
  targets,
  options: { legend: { displayMode: 'table', placement: 'right', calcs: ['max', 'mean'] }, tooltip: { mode: 'multi', sort: 'desc' } },
  fieldConfig: {
    defaults: {
      unit,
      custom: { lineWidth: 2, fillOpacity: 8, showPoints: 'never', spanNulls: true,
        thresholdsStyle: { mode: extra.sloLine ? 'line+area' : 'off' } },
      thresholds: { mode: 'absolute', steps: extra.sloLine
        ? [{ color: 'transparent', value: null }, { color: 'red', value: extra.sloLine }]
        : [{ color: 'green', value: null }] },
      min: 0,
    },
    overrides: extra.overrides ?? [],
  },
});

const row = (title, y) => ({ id: ++id, type: 'row', title, collapsed: false, gridPos: { h: 1, w: 24, x: 0, y }, panels: [] });

const green = (v = null) => ({ color: 'green', value: v });
const panels = [
  row('k6: what users experience', 0),
  stat('Virtual users', 0, 1, `sum(k6_vus{${RUN}})`, 'none', [green()], 'Simulated users running right now.'),
  stat('Requests / s', 6, 1, `sum(irate(k6_http_reqs_total{${USER}}[$__rate_interval]))`, 'reqps', [green()], 'Throughput of user traffic (setup requests excluded).'),
  stat('Error rate', 12, 1,
    `sum(rate(k6_http_reqs_total{${USER}, expected_response="false"}[$__rate_interval])) / sum(rate(k6_http_reqs_total{${USER}}[$__rate_interval])) or vector(0)`,
    'percentunit', [green(), { color: 'orange', value: 0.005 }, { color: 'red', value: 0.01 }], 'SLO: below 1 %.'),
  stat('Slowest endpoint p95', 18, 1, `max(k6_http_req_duration_p95{${USER}})`, 's',
    [green(), { color: 'orange', value: 0.4 }, { color: 'red', value: 0.5 }], 'The highest per-endpoint 95th percentile in the last interval. SLO: p95 below 500 ms.'),

  series('Load vs throughput', 0, 5, 12, [
    target(`sum(k6_vus{${RUN}})`, 'virtual users', 'A'),
    target(`sum(irate(k6_http_reqs_total{${USER}}[$__rate_interval]))`, 'requests/s', 'B'),
  ], 'short', {
    description: 'When requests/s stops rising while users keep rising, the system has hit its limit.',
    overrides: [{ matcher: { id: 'byName', options: 'requests/s' }, properties: [{ id: 'custom.axisPlacement', value: 'right' }, { id: 'unit', value: 'reqps' }] }],
  }),
  series('Response time p95 by endpoint', 12, 5, 12, [
    target(`max by (name) (k6_http_req_duration_p95{${USER}})`, '{{name}}'),
  ], 's', { sloLine: 0.5, description: 'Red area = above the 500 ms SLO.' }),

  series('Response time percentiles (all user traffic)', 0, 13, 12, [
    target(`max(k6_http_req_duration_p50{${USER}})`, 'p50 (slowest endpoint)', 'A'),
    target(`max(k6_http_req_duration_p95{${USER}})`, 'p95 (slowest endpoint)', 'B'),
    target(`max(k6_http_req_duration_p99{${USER}})`, 'p99 (slowest endpoint)', 'C'),
    target(`max(k6_recommendation_duration_p95{${RUN}})`, 'recommendation p95', 'D'),
  ], 's', { sloLine: 0.5 }),
  series('Errors / s by endpoint and status', 12, 13, 12, [
    target(`sum by (name, status) (irate(k6_http_reqs_total{${USER}, expected_response="false"}[$__rate_interval]))`, '{{name}} {{status}}'),
  ], 'reqps', { description: 'Status 0 means no response at all (timeout or connection refused).' }),

  row('QuickPizza: why it behaves that way', 21),
  series('CPU (cores used)', 0, 22, 8, [
    target(`sum(rate(container_cpu_usage_seconds_total{${QP}}[$__rate_interval]))`, 'quickpizza'),
  ], 'short', { description: 'Docker is capped at 4 CPUs (.wslconfig); approaching that ceiling means CPU is the bottleneck.' }),
  series('Memory (working set)', 8, 22, 8, [
    target(`sum(container_memory_working_set_bytes{${QP}})`, 'quickpizza'),
  ], 'bytes', { description: 'A steady climb during a soak test suggests a leak.' }),
  series('Goroutines (concurrent work in the app)', 16, 22, 8, [
    target('go_goroutines{job="quickpizza"}', 'goroutines'),
  ], 'short', { description: 'Go creates one per in-flight request; a pile-up means requests are waiting.' }),
];

const dashboard = {
  uid: 'k6-load-test',
  title: 'k6 load test: QuickPizza',
  description: 'Live k6 results next to the app container metrics. One run at a time via the Run selector.',
  tags: ['k6', 'performance'],
  timezone: 'browser',
  editable: true,
  graphTooltip: 1,
  refresh: '5s',
  time: { from: 'now-15m', to: 'now' },
  schemaVersion: 39,
  version: 1,
  templating: {
    list: [{
      name: 'testid', label: 'Run', type: 'query', datasource: ds,
      query: { query: 'label_values(k6_vus, testid)', refId: 'runs' },
      definition: 'label_values(k6_vus, testid)',
      refresh: 2, sort: 2, includeAll: false, multi: false,
      current: {},
    }],
  },
  annotations: { list: [] },
  panels,
};

writeFileSync(process.argv[2], JSON.stringify(dashboard, null, 2) + '\n');
console.log(`wrote ${panels.length} panels to ${process.argv[2]}`);
