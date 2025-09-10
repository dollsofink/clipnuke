import { wp } from "../net/wp-client.js";
/**
 * WordPress-backed paywall adapter.
 * Fetches and caches signed entitlements from clipnuke.org.
 */
let cache = { token: null, ent: null, exp: 0 };
export const WPPaywall = {
  /** Set the current JWT token to authorize REST calls. */
  async setToken(token) { cache.token = token; },
  /** Resolve the current feature flags from clipnuke.org. */
  async getFeatureFlags() {
    if (!cache.token) return {};
    if (cache.ent && cache.exp && Date.now() < cache.exp - 60_000) return cache.ent.flags || {};
    const ent = await wp.entitlements(cache.token);
    // TODO: verify ent.signature with WP public key (JWKS/HMAC)
    cache.ent = ent; cache.exp = (ent?.exp || 0) * 1000;
    return ent?.flags || {};
  },
  /** Check whether a given feature is enabled by entitlements. */
  async isEnabled(name) {
    const flags = await this.getFeatureFlags();
    return !!flags[name];
  },
};
