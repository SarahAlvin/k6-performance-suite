// Smoke test: does every endpoint the suite relies on work, with the SLO thresholds switched on?
// 2 virtual users for 1 minute. Run before any heavier test, and in CI on every push.
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { ANON_TOKEN, BASE_URL, SLO_THRESHOLDS, assertSafeTarget } from '../src/config.js';

assertSafeTarget('smoke');

export const options = {
  vus: 2,
  duration: '1m',
  thresholds: SLO_THRESHOLDS,
};

const json = (token) => ({
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `token ${token}` } : {}) },
});

const restrictions = {
  maxCaloriesPerSlice: 1000,
  mustBeVegetarian: false,
  excludedIngredients: [],
  excludedTools: [],
  maxNumberOfToppings: 5,
  minNumberOfToppings: 2,
};

export default function () {
  group('public', () => {
    check(http.get(`${BASE_URL}/healthz`, { tags: { name: 'healthz' } }), { 'healthz 200': (r) => r.status === 200 });
    const quotes = http.get(`${BASE_URL}/api/quotes`, { tags: { name: 'quotes' } });
    check(quotes, {
      'quotes 200': (r) => r.status === 200,
      'quotes has items': (r) => r.json('quotes').length > 0,
    });
  });

  group('anonymous recommendation', () => {
    const res = http.post(`${BASE_URL}/api/pizza`, JSON.stringify(restrictions), { ...json(ANON_TOKEN), tags: { name: 'pizza' } });
    check(res, {
      'pizza 200': (r) => r.status === 200,
      'pizza has a name': (r) => typeof r.json('pizza.name') === 'string',
      'pizza has ingredients': (r) => r.json('pizza.ingredients').length > 0,
    });
  });

  group('customer', () => {
    // A unique user per iteration keeps the smoke test independent of any test data.
    const username = `smoke_${__VU}_${__ITER}_${Date.now()}`;
    const password = 'smoke-pass-123';
    const created = http.post(`${BASE_URL}/api/users`, JSON.stringify({ username, password }), { ...json(), tags: { name: 'register' } });
    check(created, { 'register 201': (r) => r.status === 201 });

    const login = http.post(`${BASE_URL}/api/users/token/login`, JSON.stringify({ username, password }), { ...json(), tags: { name: 'login' } });
    check(login, { 'login 200': (r) => r.status === 200, 'login returns a token': (r) => (r.json('token') || '').length === 16 });
    const token = login.json('token');

    const pizza = http.post(`${BASE_URL}/api/pizza`, JSON.stringify(restrictions), { ...json(token), tags: { name: 'pizza' } });
    const pizzaId = pizza.json('pizza.id');
    const rated = http.post(`${BASE_URL}/api/ratings`, JSON.stringify({ pizza_id: pizzaId, stars: 5 }), { ...json(token), tags: { name: 'rate' } });
    check(rated, { 'rate 201': (r) => r.status === 201 });

    const mine = http.get(`${BASE_URL}/api/ratings`, { ...json(token), tags: { name: 'my-ratings' } });
    check(mine, { 'my ratings include the new one': (r) => r.json('ratings').some((x) => x.pizza_id === pizzaId) });
  });

  group('admin', () => {
    const login = http.post(`${BASE_URL}/api/admin/login?user=admin&password=admin`, null, { tags: { name: 'admin-login' } });
    check(login, { 'admin login 200': (r) => r.status === 200 });
    // k6 keeps the admin_token cookie for this virtual user, like a browser would.
    const recent = http.get(`${BASE_URL}/api/internal/recommendations`, { tags: { name: 'admin-recommendations' } });
    check(recent, { 'admin recommendations 200': (r) => r.status === 200 });
  });

  sleep(1);
}
