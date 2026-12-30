# k6 Performance Suite: Requirements

| | |
|---|---|
| **Status** | Draft v0.1, awaiting review |
| **Date** | 2026-12-30 |
| **Owner** | SarahAlvin (QA) |
| **Target (system under test)** | Grafana **QuickPizza** v0.15.32, the official k6 demo app, running locally in Docker |
| **Tools** | **k6 v2.4.0** · Prometheus + Grafana (Docker) · GitHub Actions |
| **Repo** | `SarahAlvin/k6-performance-suite`, **public from the start** (no secrets, no personal data) |

---

## 1. Purpose

A performance-testing project that answers the questions a team asks before a release:

1. **Does it meet its targets under normal load?** (response times, error rate)
2. **How much load can it take before it breaks, and how does it break?** (breaking point, bottleneck)
3. **Does it recover after a traffic spike?**
4. **Does it degrade over time?** (memory leaks, slow creep in a longer run)

**The portfolio headline:**

> *"I load-tested a web API with k6: realistic user journeys, six test types (smoke, load, stress, spike, soak,
> breakpoint), SLO-based thresholds, live Grafana dashboards, a breaking-point analysis, and a CI performance gate."*

### 1.1 Why a local target

Load testing a system you don't own is effectively a denial-of-service attack. QuickPizza is built by Grafana for
practising k6 and runs on this PC, so it can be pushed to failure safely. Grafana also hosts public instances, but
those are only for small, gentle tests and are **not used** for load in this project.

### 1.2 Learning goals

| Area | You will learn |
|---|---|
| Test types | Smoke, average load, stress, spike, soak, breakpoint, and when to use each |
| Workload modelling | Virtual users (closed model) vs arrival rate (open model); think time; ramp-up profiles |
| k6 scripting | Scenarios and executors, checks, thresholds, groups and tags, custom metrics, test data (`SharedArray`), correlation (login token reuse) |
| Metrics | Percentiles (p90/p95/p99) vs averages, throughput (RPS), error rate, latency breakdown (waiting vs receiving) |
| Analysis | Finding the knee of the curve, Little's Law sanity checks, separating client limits from server limits |
| Observability | Streaming k6 metrics to Prometheus, Grafana dashboards, correlating with container CPU/memory |
| Automation | A performance gate in CI that fails a build when SLOs are breached |

---

## 2. Decisions so far

| Question | Answer | Effect |
|---|---|---|
| Target | QuickPizza on this PC | Stress and breakpoint tests are allowed; results reflect one laptop, not production |
| Reporting | Live Grafana dashboards + HTML reports | Prometheus + Grafana in Docker Compose; k6 streams metrics to Prometheus |
| Repo | Public from the start | No secrets anywhere; `.env` not needed |

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph PC["This PC"]
    K6["k6 v2.4.0<br/>(runs on Windows)"]
    subgraph Docker["Docker (WSL2, capped at 4 CPUs / 4 GB)"]
      QP["QuickPizza<br/>:3333"]
      PR[("Prometheus<br/>:9090")]
      GF["Grafana<br/>:3000"]
      CA["cAdvisor<br/>container CPU/memory"]
    end
  end
  K6 -- "HTTP load" --> QP
  K6 -- "metrics (remote write)" --> PR
  CA --> PR
  PR --> GF
  K6 -- "end of run" --> HTML["HTML report<br/>+ JSON summary"]
```

- **k6 runs natively on Windows**, while QuickPizza runs inside Docker's VM, which is capped at 4 CPUs and 4 GB by
  `.wslconfig`. That partly separates the load generator from the target. They still share one laptop (i5-8265U, 4
  cores / 8 threads), which is the main limit on how meaningful absolute numbers are (§10).
- **cAdvisor** reports QuickPizza's CPU and memory, so the dashboards show *why* latency rises, not only *that* it does.
  ⚠ Verify cAdvisor works under Docker Desktop on Windows; the fallback is sampling `docker stats` into a CSV.

---

## 4. What gets tested

### 4.1 User journeys (from the QuickPizza API, confirmed by exploration in Phase 1)

| Journey | Steps | Share of virtual users |
|---|---|---|
| **Browser** (anonymous) | Home page → list of ingredients/tools → a pizza recommendation | ~60 % |
| **Customer** (logged in) | Log in → get recommendations → rate a pizza → view own ratings | ~35 % |
| **Admin** | Log in as admin → view recent recommendations | ~5 % |

Users come from a **test data file** (`SharedArray`) so each virtual user logs in as a different customer. The login
**token is reused** within a session (correlation), as a real client would.

### 4.2 Test types

| Test | Question it answers | Profile (initial values, tuned in Phase 3) | Duration |
|---|---|---|---|
| **Smoke** | Does the script work at all? | 1–2 VUs | 1 min |
| **Average load** | Does it meet SLOs under normal traffic? | ramp to 50 VUs, hold, ramp down | ~10 min |
| **Stress** | How does it behave above normal? | steps to 2–3× average load | ~15 min |
| **Spike** | Does it survive and recover from a sudden surge? | 10 → 300 VUs in 10 s, hold 1 min, back down | ~5 min |
| **Soak** (short) | Does anything creep over time (memory, latency)? | average load held for 30–60 min | 30–60 min |
| **Breakpoint** | What's the maximum throughput before SLOs fail? | arrival rate ramping until thresholds abort the test | until failure |

Average load, stress and spike use a **closed model** (virtual users with think time). The breakpoint test uses an
**open model** (`ramping-arrival-rate`), because "requests per second the system can sustain" is the question.

### 4.3 Service level objectives (SLOs) → k6 thresholds

| SLO | Threshold | Applies to |
|---|---|---|
| Fast for most users | `http_req_duration` **p95 < 500 ms**, p99 < 1,000 ms | all requests |
| Recommendations fast | custom metric `recommendation_duration` p95 < 800 ms | recommendation endpoint |
| Reliable | `http_req_failed` **rate < 1 %** | all requests |
| Correct | `checks` **rate > 99 %** | all responses (status, body shape) |
| Breakpoint stop rule | abort when p95 > 1,000 ms or errors > 5 % for 30 s | breakpoint test only |

Thresholds turn a run into **pass/fail**: k6 exits non-zero when one is breached, which is what the CI gate uses.

---

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-1 | One script per test type in `tests/`, sharing journeys from `src/journeys/` (no copy-paste). |
| FR-2 | Every request has a **check** (status, and response shape where it matters) and a **tag** naming its endpoint, so results break down per endpoint. |
| FR-3 | Every test has the SLO thresholds from §4.3; the breakpoint test also has the stop rule. |
| FR-4 | Think time between steps is randomised (e.g. 1–3 s) so virtual users don't move in lockstep. |
| FR-5 | Test data (users) comes from a file loaded with `SharedArray`; nothing is hard-coded per VU. |
| FR-6 | The base URL comes from an environment variable (`BASE_URL`), default `http://localhost:3333`. |
| FR-7 | Every run streams metrics to Prometheus, and writes an **HTML report** and a **JSON summary** to `results/`. |
| FR-8 | Grafana shows a k6 dashboard (latency percentiles, RPS, errors, VUs, per-endpoint breakdown) next to QuickPizza's CPU and memory. Dashboards are provisioned from files, not clicked together by hand. |
| FR-9 | One command per test: `npm run smoke`, `load`, `stress`, `spike`, `soak`, `breakpoint` (or equivalent scripts). |
| FR-10 | GitHub Actions runs the **smoke** test against QuickPizza started as a service container on every push; a breached threshold fails the build. |
| FR-11 | A **results report** (`docs/RESULTS.md`) for each test type: what was run, key numbers, charts/screenshots, findings. |
| FR-12 | A **breaking-point analysis**: maximum sustainable RPS, where latency bends (the knee), what fails first (latency vs errors), and evidence for the bottleneck (CPU, memory or the load generator itself). |
| FR-13 | **Fault injection** (if QuickPizza supports it, ⚠ verify in Phase 1): run the average load test with added latency or errors and show the thresholds catching it. |

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 | **$0**, everything local or on free GitHub features. |
| NFR-2 | **Safe:** load only ever targets `localhost` or the CI service container. A guard in the shared config refuses to run anything above smoke level against a non-local `BASE_URL`. |
| NFR-3 | **Fair measurements:** close heavy apps before stress/breakpoint runs; record PC load during each run; note the load generator's own CPU so a client bottleneck isn't mistaken for a server one. |
| NFR-4 | **Reproducible:** pinned image versions (QuickPizza, Prometheus, Grafana, cAdvisor), recorded k6 version, fixed test parameters in code. |
| NFR-5 | **Readable:** a reviewer can tell what each test does from its file header and the README. |

---

## 7. Repository layout (planned)

```text
k6-performance-suite/
├── compose.yml              # QuickPizza + Prometheus + Grafana + cAdvisor (pinned versions)
├── grafana/                 # provisioned datasource + dashboards (JSON)
├── prometheus/              # prometheus.yml
├── src/
│   ├── config.js            # BASE_URL, SLO thresholds, safety guard
│   ├── journeys/            # browser.js, customer.js, admin.js
│   └── data/users.csv       # test users
├── tests/                   # smoke.js, load.js, stress.js, spike.js, soak.js, breakpoint.js
├── results/                 # HTML reports + JSON summaries (git-ignored except a curated set)
├── .github/workflows/       # CI performance gate
└── docs/                    # REQUIREMENTS, TEST-PLAN, RESULTS
```

---

## 8. Phased build plan

| Phase | Goal | ✅ Done when | Time |
|---|---|---|---|
| **0. Setup** | k6 installed, public repo, QuickPizza running | `k6 version` works; QuickPizza answers on :3333; first commit pushed | ~30 min |
| **1. Explore + smoke** | Learn the API, write the first script | Endpoints and auth documented; smoke test passes all checks and thresholds | ~1 h |
| **2. Journeys** | Realistic users | Three journeys with checks, tags, think time, test data and token reuse; smoke runs all three | ~1.5 h |
| **3. Observability** | Live dashboards | Prometheus + Grafana + cAdvisor in Compose; a run appears live in Grafana with container CPU/memory | ~1.5 h |
| **4. Test types** | Average load, stress, spike, soak, breakpoint | Each runs with its profile; HTML report + JSON summary saved | ~2 h (+ soak wait) |
| **5. Analysis** | Breaking point and bottleneck | `docs/RESULTS.md` with numbers, charts and findings; fault-injection run if supported | ~1.5 h |
| **6. CI + publish** | Performance gate, README | GitHub Actions smoke gate green; README with results and screenshots; report on GitHub Pages | ~1 h |

**Total: about 9 hours**, roughly 4 sessions.

---

## 9. Acceptance criteria ("v1 done")

1. `npm run smoke` / `load` / `stress` / `spike` / `soak` / `breakpoint` each run and produce an HTML report.
2. The average load test meets all SLO thresholds, or the failure is explained in the results.
3. The breakpoint test finds a maximum sustainable throughput, with the bottleneck identified and evidence shown.
4. Grafana dashboards are provisioned from files and show k6 metrics alongside container CPU/memory.
5. CI runs the smoke test on every push; a breached threshold fails the build.
6. README, test plan and results report published; repo public.

---

## 10. Risks and limitations

| # | Risk | Mitigation |
|---|---|---|
| R1 | Load generator and target share one laptop, so they compete for CPU | k6 on Windows, target capped inside Docker; record k6's own CPU; state the limitation plainly in the results |
| R2 | Absolute numbers don't predict a real server's capacity | Focus the analysis on shape (where it bends, what fails first) and on method, not on headline RPS |
| R3 | Accidentally pointing a heavy test at a public site | Safety guard (NFR-2) |
| R4 | cAdvisor may not see containers under Docker Desktop on Windows | Fallback: `docker stats` sampler |
| R5 | QuickPizza's API or fault-injection options differ from this plan | Phase 1 explores and documents the real API first |
| R6 | A long soak run ties up the PC | Keep soak to 30–60 min and run it when the PC isn't needed |

**Open question for you:**

| # | Question |
|---|---|
| Q1 | Is about 9 hours over ~4 sessions OK, and can you leave the PC running for one 30–60-minute soak test? |
