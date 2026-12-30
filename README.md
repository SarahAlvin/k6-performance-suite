# k6 Performance Suite

Performance tests for a web API with [k6](https://grafana.com/docs/k6/): realistic user journeys, smoke / load /
stress / spike / soak / breakpoint tests, SLO-based thresholds, live Grafana dashboards and a CI performance gate.

The system under test is Grafana's **QuickPizza** demo app, run locally in Docker, so it can be load-tested
safely until it breaks.

> 🚧 Work in progress. See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for the plan.

## Run

```bash
docker compose up -d          # QuickPizza :3333, Prometheus :9090, Grafana :3000, cAdvisor
k6 version                    # k6 v2.4.0
npm run smoke                 # 1 user per journey for 1 minute, all SLO thresholds on
npm run load                  # also: stress, spike, soak, breakpoint
```

Watch a run live at http://localhost:3000 (pick it in the **Run** selector). Each run also leaves an HTML report
and a JSON summary in `results/<test>-<timestamp>/`.

| Test | Load shape | Length |
|---|---|---|
| smoke | 1 virtual user per journey | 1.5 min |
| load | ramp to 50 users, hold 5 min | 8.5 min |
| stress | 50 → 100 → 150 users, 3 min each | 14.5 min |
| spike | 10 → 300 users in 10 s, hold 1 min, recovery | 5.5 min |
| soak | 50 users for 30 min | 33.5 min |
| breakpoint | new journeys rising to 300/s; stops itself 30 s after an SLO breach | ≤ 10.5 min |

Traffic mix: 60 % anonymous browsers, 35 % logged-in customers, 5 % admins (`src/journeys/`).
The API the tests use is documented in [docs/SUT-API.md](docs/SUT-API.md).
