// Admin (~5 % of traffic): logs in once per virtual user and keeps the session, then keeps an eye on
// the latest recommendations.
import { sleep } from 'k6';
import { adminLogin, adminRecommendations } from '../api.js';
import { thinkTime } from './shared.js';

let adminToken; // per virtual user, survives across iterations (unlike k6's cookie jar)

export function adminJourney() {
  if (!adminToken) {
    adminToken = adminLogin();
    if (!adminToken) {
      sleep(1);
      return; // the failed login is already counted by its check
    }
    sleep(thinkTime());
  }
  adminRecommendations(adminToken);
  sleep(thinkTime(3, 6)); // admins refresh less often than customers click
}
