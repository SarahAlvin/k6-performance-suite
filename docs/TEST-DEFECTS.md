# Test defects

Problems found in **the tests themselves** (not in QuickPizza). Each was caught by a failing or suspicious
result, root-caused before blaming the system under test, and fixed.

| ID | Found | Symptom | Root cause | Fix |
|---|---|---|---|---|
| TD-001 | Phase 2 smoke | `admin recommendations 200` failed 12 of 13 times; the first call passed | k6 empties each virtual user's **cookie jar at the start of every iteration**. The admin journey logged in once and relied on the `admin_token` cookie, which was gone from iteration 2 on. The server only checks that the cookie is present (`pkg/http/http.go`), confirming a 401 from a missing cookie | Keep the token in per-VU state and send it with the `cookies` request parameter (`src/api.js` `adminRecommendations`) |
| TD-002 | Phase 2 smoke | Overall p95 was 214 ms although no user-facing endpoint except login came close | The 100 test-user registrations in `setup()` (slow: password hashing) were counted in `http_req_duration` with the real traffic | Journey scenarios carry the tag `traffic:user`; the HTTP SLO thresholds only count that tag (`src/config.js`). User-traffic p95 became 119 ms |
