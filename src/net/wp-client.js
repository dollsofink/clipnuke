import { WPClient } from "@clipnuke/license-wp-sdk";
/** Shared WP client for ClipNuke library code. */
export const wp = new WPClient(process.env.CLIPNUKE_WP_URL || "https://clipnuke.org");
