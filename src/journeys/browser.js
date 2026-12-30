// Anonymous visitor (~60 % of traffic): opens the site, reads a quote, looks at the menu,
// asks for a recommendation or two, and leaves.
import { sleep } from 'k6';
import { ANON_TOKEN } from '../config.js';
import { catalogue, homePage, quotes, recommend } from '../api.js';
import { randomRestrictions, thinkTime } from './shared.js';

export function browserJourney() {
  homePage();
  quotes();
  sleep(thinkTime());
  catalogue(ANON_TOKEN);
  sleep(thinkTime());
  recommend(ANON_TOKEN, randomRestrictions());
  sleep(thinkTime());
  if (Math.random() < 0.5) {
    recommend(ANON_TOKEN, randomRestrictions()); // half of visitors try a second pizza
    sleep(thinkTime());
  }
}
