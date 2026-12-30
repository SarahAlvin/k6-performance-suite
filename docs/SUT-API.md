# System under test: QuickPizza API

Grafana's QuickPizza `0.15.32` (`ghcr.io/grafana/quickpizza-local:0.15.32`) on `http://localhost:3333`.
Confirmed against the running app on 2026-12-30; routes from
[`pkg/http/http.go`](https://github.com/grafana/quickpizza/blob/main/pkg/http/http.go).

## Authentication

| Kind | How to get it | How to send it |
|---|---|---|
| **User token** (16 characters) | `POST /api/users/token/login` `{"username","password"}` → `{"token":"…"}` | Header `Authorization: token <token>` (or cookie `qp_user_token`) |
| **Anonymous token** | Any 16-character string is accepted, e.g. `abcdef0123456789` (used in Grafana's own examples) | Same header |
| **Admin** (default `admin` / `admin`) | `POST /api/admin/login?user=admin&password=admin` → `{"token":"…"}` (20 characters) **and** cookie `admin_token` | The cookie; k6 keeps it per virtual user automatically |

## Endpoints used by the tests

| Method | Path | Auth | Confirmed response |
|---|---|---|---|
| GET | `/healthz` | none | `200` |
| GET | `/api/quotes` | none | `200` `{"quotes":[…]}` |
| GET | `/api/doughs` | token | `200` `{"doughs":[{ID,name,caloriesPerSlice}]}`; `401` without |
| GET | `/api/tools` | token | `200` `{"tools":["Knife","Pizza cutter","Scissors"]}` |
| GET | `/api/ingredients/{type}` | token | `200` `{"ingredients":[{ID,name,caloriesPerSlice,vegetarian}]}`; types include `topping` |
| POST | `/api/pizza` | token | `200` `{"pizza":{id,name,dough,ingredients,tool}}`; `401` without |
| POST | `/api/users` | none | `201` `{"id","username"}` |
| POST | `/api/users/token/login` | none | `200` `{"token"}`; `401` on a wrong password |
| POST | `/api/ratings` | user token | `201` `{"id","stars","pizza_id"}` |
| GET | `/api/ratings` | user token | `200` `{"ratings":[…]}` (only that user's) |
| POST | `/api/admin/login?user=&password=` | none | `200` `{"token"}` + cookie `admin_token` |
| GET | `/api/internal/recommendations` | admin cookie | `401` without the cookie |
| GET | `/metrics` | none | Prometheus metrics (Go runtime, HTTP server) |

Recommendation request body:

```json
{ "maxCaloriesPerSlice": 1000, "mustBeVegetarian": false, "excludedIngredients": [], "excludedTools": [],
  "maxNumberOfToppings": 5, "minNumberOfToppings": 2 }
```

## Fault injection (environment variables on the QuickPizza container)

| Variable | Effect | Value format |
|---|---|---|
| `QUICKPIZZA_DELAY_RECOMMENDATIONS_API_PIZZA_POST` | Adds latency to every `POST /api/pizza` | Go duration, e.g. `300ms`, `2s` |
| `QUICKPIZZA_DELAY_RECOMMENDATIONS` | Adds latency to every recommendations-service endpoint | Go duration |
| `QUICKPIZZA_DELAY_COPY_API_QUOTES` | Adds latency to `/api/quotes` | Go duration |
| `QUICKPIZZA_FAIL_RATE_RECOMMENDATIONS_API_PIZZA_POST` | Fails that share of `POST /api/pizza` requests at random | Integer percent `0`–`100` |

## Other endpoints (not used)

Generic test helpers (`/api/delay/{d}`, `/api/status/{code}`, `/api/bytes/{n}`, `/api/get|post|put|patch|delete`,
`/api/cookies`, `/api/headers`, `/api/basic-auth/…`), WebSockets (`/ws`), the classic `test.k6.io` pages, and
`/debug/pprof/` (Go profiling).
