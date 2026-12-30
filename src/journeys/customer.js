// Logged-in customer (~35 % of traffic): logs in once per virtual user and reuses the token (as a real
// client keeps its session), then repeatedly gets recommendations, rates them and checks their ratings.
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { login, myRatings, rate, recommend } from '../api.js';
import { randomRestrictions, thinkTime } from './shared.js';

/** Test users, loaded once and shared read-only by all virtual users. Registered in setup(). */
export const users = new SharedArray('users', () => JSON.parse(open('../data/users.json')));

let token; // per virtual user: k6 gives each VU its own copy of module state

export function customerJourney() {
  if (!token) {
    const user = users[(__VU - 1) % users.length]; // a different test user per VU
    token = login(user.username, user.password);
    if (!token) {
      sleep(1);
      return; // the failed login is already counted by its check
    }
    sleep(thinkTime());
  }
  const pizzaId = recommend(token, randomRestrictions());
  sleep(thinkTime());
  if (pizzaId !== undefined) {
    rate(token, pizzaId, 1 + Math.floor(Math.random() * 5));
    sleep(thinkTime());
  }
  myRatings(token);
  sleep(thinkTime());
}
