# k6 Performance Suite

Performance tests for a web API with [k6](https://grafana.com/docs/k6/): realistic user journeys, smoke / load /
stress / spike / soak / breakpoint tests, SLO-based thresholds, live Grafana dashboards and a CI performance gate.

The system under test is Grafana's **QuickPizza** demo app, run locally in Docker, so it can be load-tested
safely until it breaks.

> 🚧 Work in progress. See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for the plan.

## Run

```bash
docker compose up -d          # QuickPizza on http://localhost:3333
k6 version                    # k6 v2.4.0
```
