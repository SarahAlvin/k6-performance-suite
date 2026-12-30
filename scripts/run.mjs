// Runs one test the same way every time:  node scripts/run.mjs <test> [extra k6 args]
//  - a unique run id (testid tag) so Grafana can show one run at a time
//  - live metrics to Prometheus when the lab is up (skipped with a warning otherwise, e.g. in CI)
//  - an HTML report and a JSON summary in results/<run id>/
//  - on Windows, host CPU and k6's own CPU every 5 s (host-cpu.csv), to tell a load-generator limit
//    from a system-under-test limit
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [test, ...extraArgs] = process.argv.slice(2);
const testFile = join('tests', `${test}.js`);
if (!test || !existsSync(testFile)) {
  console.error('Usage: node scripts/run.mjs <smoke|load|stress|spike|soak|breakpoint> [extra k6 args]');
  process.exit(2);
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const runId = `${test}-${stamp}`;
const outDir = join('results', runId);
mkdirSync(outDir, { recursive: true });

const PROMETHEUS = process.env.PROMETHEUS_URL ?? 'http://localhost:9090';
const prometheusUp = await fetch(`${PROMETHEUS}/-/ready`).then((r) => r.ok, () => false);

const args = ['run', '--tag', `testid=${runId}`, '--summary-export', join(outDir, 'summary.json'),
  '--summary-trend-stats', 'avg,min,med,max,p(90),p(95),p(99)'];
if (prometheusUp) args.push('-o', 'experimental-prometheus-rw');
else console.warn(`! Prometheus not reachable at ${PROMETHEUS}: no live dashboard for this run (docker compose up -d).`);
args.push(...extraArgs, testFile);

const env = {
  ...process.env,
  K6_PROMETHEUS_RW_SERVER_URL: `${PROMETHEUS}/api/v1/write`,
  // Response-time percentiles sent to Prometheus, computed per push interval (5 s).
  K6_PROMETHEUS_RW_TREND_STATS: 'p(50),p(90),p(95),p(99),max',
  K6_PROMETHEUS_RW_PUSH_INTERVAL: '5s',
  // k6's built-in web dashboard, exported as a self-contained HTML report when the test ends.
  K6_WEB_DASHBOARD: 'true',
  K6_WEB_DASHBOARD_EXPORT: join(outDir, 'report.html'),
  K6_WEB_DASHBOARD_PERIOD: '5s',
};

const k6 = ['C:\\Program Files\\k6\\k6.exe'].find(existsSync) ?? 'k6';
console.log(`> run ${runId}${prometheusUp ? '  (live: http://localhost:3000)' : ''}`);
// typeperf ships with Windows. Per-process CPU is summed over cores (800 % = all 8 logical CPUs busy).
const sampler = process.platform === 'win32'
  ? spawn('typeperf', ['\\Processor(_Total)\\% Processor Time', '\\Process(k6)\\% Processor Time',
      '-si', '5', '-f', 'CSV', '-o', join(outDir, 'host-cpu.csv'), '-y'], { stdio: 'ignore' })
  : undefined;

const { status } = spawnSync(k6, args, { stdio: 'inherit', env });
sampler?.kill();
console.log(`> results in ${outDir}  (exit ${status})`);
process.exit(status ?? 1);
