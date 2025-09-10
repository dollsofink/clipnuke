import { WPPaywall } from "./paywall/wp.js";
import * as cta from "./ui/cta.js";
import * as classes from "./classes/index.js";
import ShellIntegration from "./classes/shell-integration.js";

/**
 * The ClipNuke façade exported by the npm library.
 * @property {object} classes - Auto-indexed classes (future)
 * @property {object} helpers - Auto-indexed helpers (future)
 * @property {object} paywall - Paywall API (getFeatureFlags, isEnabled, setToken)
 * @property {object} cta - CTA helper API
 */
export const ClipNuke = {
  version: "0.3.1",
  classes: {
    ...classes,
    ShellIntegration,
  },
  helpers: {},
  paywall: {
    getFeatureFlags: () => WPPaywall.getFeatureFlags(),
    isEnabled: (name) => WPPaywall.isEnabled(name),
    setToken: (t) => WPPaywall.setToken(t),
  },
  cta,
};
export default ClipNuke;
