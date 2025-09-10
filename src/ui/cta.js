import { wp } from "../net/wp-client.js";
/** Fetch dynamic CTA copy (toolbar text, CLI welcome, etc.) cached for 10 minutes. */
let cache = null; let ts = 0;
export async function getCtaCopy() {
  if (cache && Date.now() - ts < 10 * 60_000) return cache;
  cache = await wp.cta();
  ts = Date.now();
  return cache;
}
