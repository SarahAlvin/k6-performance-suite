// Turns one run's files into a short Markdown result:  node scripts/summarize.mjs results/<run id>
// Reads summary.json (k6), host-cpu.csv (the runner's sampler) and, for the run's time window, QuickPizza's
// peak CPU and memory from Prometheus. Writes results/<run id>/RESULT.md and prints it.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, 'summary.json'))) {
  console.error('Usage: node scripts/summarize.mjs results/<run id>');
  process.exit(2);
}
const runId = basename(dir);
const { metrics } = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
const PROMETHEUS = process.env.PROMETHEUS_URL ?? 'http://localhost:9090';

const ms = (v) => (v === undefined ? 'n/a' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const pct = (v) => `${(v * 100).toFixed(2)} %`;

// Time window: the run id holds the UTC start; summary.json is written when the run ends.
const [, d, t] = runId.match(/-(\d{8})-(\d{6})$/);
const start = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +t.slice(0, 2), +t.slice(2, 4), +t.slice(4, 6)) / 1000;
const end = statSync(join(dir, 'summary.json')).mtimeMs / 1000;
const seconds = Math.round(end - start);

async function peak(expr) {
  try {
    const url = `${PROMETHEUS}/api/v1/query?${new URLSearchParams({ query: `max_over_time((${expr})[${seconds}s:5s])`, time: String(end) })}`;
    const res = await (await fetch(url)).json();
    return res.data.result.length ? Number(res.data.result[0].value[1]) : undefined;
  } catch {
    return undefined; // lab not running
  }
}
const QP = 'container_label_com_docker_compose_service="quickpizza"';
const qpCpu = await peak(`sum(rate(container_cpu_usage_seconds_total{${QP}}[30s]))`);
const qpMem = await peak(`sum(container_memory_working_set_bytes{${QP}})`);
const peakRps = await peak(`sum(irate(k6_http_reqs_total{testid="${runId}", traffic="user"}[30s]))`);

// Host CPU from typeperf: columns are time, total CPU %, k6 CPU % (summed over cores).
let host = { avg: undefined, max: undefined, k6Max: undefined };
const csvPath = join(dir, 'host-cpu.csv');
if (existsSync(csvPath)) {
  const rows = readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1)
    .map((line) => line.split('","').map((c) => Number(c.replace(/"/g, ''))))
    .filter((r) => r.length >= 3 && !Number.isNaN(r[1]));
  const total = rows.map((r) => r[1]);
  const k6 = rows.map((r) => r[2]).filter((v) => !Number.isNaN(v));
  if (total.length) host = {
    avg: total.reduce((a, b) => a + b, 0) / total.length,
    max: Math.max(...total),
    k6Max: k6.length ? Math.max(...k6) / 8 : undefined, // 8 logical CPUs → % of the whole machine
  };
}

const dur = metrics['http_req_duration{traffic:user}'];
const failed = metrics['http_req_failed{traffic:user}'];
const checks = metrics.checks;
const breached = Object.entries(metrics)
  .flatMap(([name, m]) => Object.entries(m.thresholds ?? {}).filter(([, crossed]) => crossed).map(([rule]) => `\`${name}\` ${rule}`));
const endpoints = Object.keys(metrics)
  .filter((k) => k.startsWith('http_req_duration{name:'))
  .map((k) => [k.slice('http_req_duration{name:'.length, -1), metrics[k]])
  .sort((a, b) => b[1]['p(95)'] - a[1]['p(95)']);

const md = `### ${runId}

| | |
|---|---|
| **SLO verdict** | ${breached.length ? `❌ breached: ${breached.join(', ')}` : '✅ all thresholds met'} |
| Response time (user traffic) | median ${ms(dur.med)} · p95 **${ms(dur['p(95)'])}** · p99 ${ms(dur['p(99)'])} · max ${ms(dur.max)} |
| Errors | ${pct(failed.value)} (${failed.passes} of ${failed.passes + failed.fails} requests) |
| Checks | ${pct(checks.value)} (${checks.fails} failed) |
| Throughput | ${metrics.http_reqs.count} requests · peak ${peakRps === undefined ? 'n/a' : `${peakRps.toFixed(0)} req/s`} · ${metrics.iterations?.count ?? 0} journeys |
| Peak virtual users | ${metrics.vus_max?.max ?? 'n/a'} |
| Recommendation p95 | ${ms(metrics.recommendation_duration?.['p(95)'])} |
| QuickPizza peak CPU / memory | ${qpCpu === undefined ? 'n/a' : `${qpCpu.toFixed(2)} cores`} / ${qpMem === undefined ? 'n/a' : `${(qpMem / 2 ** 20).toFixed(0)} MiB`} |
| Host CPU avg / peak · k6 peak | ${host.avg === undefined ? 'n/a' : `${host.avg.toFixed(0)} % / ${host.max.toFixed(0)} % · ${host.k6Max?.toFixed(0)} %`} |

| Endpoint | median | p95 | p99 | max |
|---|---|---|---|---|
${endpoints.map(([n, m]) => `| ${n} | ${ms(m.med)} | ${ms(m['p(95)'])} | ${ms(m['p(99)'])} | ${ms(m.max)} |`).join('\n')}
`;
writeFileSync(join(dir, 'RESULT.md'), md);
console.log(md);
