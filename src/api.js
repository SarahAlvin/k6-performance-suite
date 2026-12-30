// Thin wrappers around the QuickPizza API: one place for URLs, headers, tags and checks.
// Every request is tagged with a stable `name`, so results can be broken down per endpoint.
import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { BASE_URL } from './config.js';

/** Time to get a pizza recommendation: the app's core feature, tracked as its own metric. */
export const recommendationDuration = new Trend('recommendation_duration', true);
export const recommendations = new Counter('recommendations');

const headers = (token) => ({
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `token ${token}` } : {}),
});

export function homePage() {
  const res = http.get(`${BASE_URL}/`, { tags: { name: 'home' } });
  check(res, { 'home 200': (r) => r.status === 200 });
}

export function quotes() {
  const res = http.get(`${BASE_URL}/api/quotes`, { tags: { name: 'quotes' } });
  check(res, { 'quotes 200': (r) => r.status === 200 });
}

/** The three catalogue calls a page makes together, sent in parallel like a browser would. */
export function catalogue(token) {
  const params = (name) => ({ headers: headers(token), tags: { name } });
  const [doughs, tools, toppings] = http.batch([
    ['GET', `${BASE_URL}/api/doughs`, null, params('doughs')],
    ['GET', `${BASE_URL}/api/tools`, null, params('tools')],
    ['GET', `${BASE_URL}/api/ingredients/topping`, null, params('toppings')],
  ]);
  check(doughs, { 'doughs 200': (r) => r.status === 200 });
  check(tools, { 'tools 200': (r) => r.status === 200 });
  check(toppings, { 'toppings 200': (r) => r.status === 200 });
}

/** Asks for a recommendation and returns the pizza id (or undefined on failure). */
export function recommend(token, restrictions) {
  const res = http.post(`${BASE_URL}/api/pizza`, JSON.stringify(restrictions), { headers: headers(token), tags: { name: 'pizza' } });
  recommendationDuration.add(res.timings.duration);
  const ok = check(res, {
    'pizza 200': (r) => r.status === 200,
    'pizza has ingredients': (r) => r.status === 200 && r.json('pizza.ingredients').length > 0,
  });
  if (ok) recommendations.add(1);
  return ok ? res.json('pizza.id') : undefined;
}

/** Registers a user; 201 (created) and 400 (already exists) both mean the user is usable. */
export function register(username, password) {
  const res = http.post(`${BASE_URL}/api/users`, JSON.stringify({ username, password }), {
    headers: headers(),
    tags: { name: 'register' },
    responseCallback: http.expectedStatuses(201, 400),
  });
  return res.status === 201 || res.status === 400;
}

/** Logs in and returns the 16-character token (or undefined). */
export function login(username, password) {
  const res = http.post(`${BASE_URL}/api/users/token/login`, JSON.stringify({ username, password }), {
    headers: headers(),
    tags: { name: 'login' },
  });
  const ok = check(res, { 'login 200 with token': (r) => r.status === 200 && (r.json('token') || '').length === 16 });
  return ok ? res.json('token') : undefined;
}

export function rate(token, pizzaId, stars) {
  const res = http.post(`${BASE_URL}/api/ratings`, JSON.stringify({ pizza_id: pizzaId, stars }), {
    headers: headers(token),
    tags: { name: 'rate' },
  });
  check(res, { 'rate 201': (r) => r.status === 201 });
}

export function myRatings(token) {
  const res = http.get(`${BASE_URL}/api/ratings`, { headers: headers(token), tags: { name: 'my-ratings' } });
  check(res, { 'my ratings 200': (r) => r.status === 200 });
}

/** Logs in as admin and returns the session token (or undefined). The app also sets it as a cookie. */
export function adminLogin() {
  const res = http.post(`${BASE_URL}/api/admin/login?user=admin&password=admin`, null, { tags: { name: 'admin-login' } });
  const ok = check(res, { 'admin login 200': (r) => r.status === 200 });
  return ok ? res.json('token') : undefined;
}

export function adminRecommendations(adminToken) {
  // k6 empties each VU's cookie jar at the start of every iteration, so the session cookie is sent
  // explicitly; relying on the jar made every iteration after the first fail with 401 (docs/TEST-DEFECTS.md TD-001).
  const res = http.get(`${BASE_URL}/api/internal/recommendations`, {
    cookies: { admin_token: adminToken },
    tags: { name: 'admin-recommendations' },
  });
  check(res, { 'admin recommendations 200': (r) => r.status === 200 });
}
