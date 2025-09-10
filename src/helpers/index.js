/**
 * Generic folder aggregator.
 * Drop this file as `index.js` inside ANY folder (e.g., /classes, /helpers),
 * and it will auto-load all modules in that folder into one “bundle” object.
 *
 * Exports:
 *   - default: the aggregated bundle object
 *   - namespace: the folder name (e.g., "classes", "helpers")
 *   - asNamespace(): a helper that returns { [namespace]: bundle }
 *
 * Bundle shape:
 *   {
 *     _namespace: string,      // folder name
 *     _path: string,           // absolute path to this folder
 *     _files: string[],        // file names that were loaded
 *     _modules: { [base]: ModuleNamespace },
 *     _duplicates: { [exportName]: Array<{file:string,value:any}> },
 *     // ...flattened named exports...
 *     // ...PascalCase aliases per file...
 *   }
 *
 * @example
 * // In /classes/index.js (THIS FILE):
 * import ClipNuke from "../clipnuke.js"; // later usage example below
 *
 * @example
 * // Quick test in a REPL/script:
 * import bundle, { namespace, asNamespace } from "./classes/index.js";
 * console.log(namespace);         // "classes"
 * console.log(Object.keys(bundle));
 * // Attach to a parent object:
 * const root = { ...asNamespace() }; // => { classes: bundle }
 *
 * @example
 * // Referencing exports:
 * // If classes/metadata.js exports `export class ContentMetadata {}`
 * // then you can access either:
 * //   bundle.ContentMetadata         (named export)
 * //   bundle.Metadata                (PascalCase alias from filename)
 */

import { readdirSync } from "node:fs";
import { extname, basename, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Absolute path to the current directory (this folder). */
const __dirname = fileURLToPath(new URL(".", import.meta.url));

/**
 * The namespace is the folder name, e.g.:
 *   /project/classes/index.js  -> "classes"
 *   /project/helpers/index.js  -> "helpers"
 * Consumers can use this to attach the bundle as `ClipNuke[namespace] = bundle`.
 * @type {string}
 */
export const namespace = basename(__dirname);

/**
 * The aggregated object containing all exports and helpers.
 * @type {Record<string, any>}
 */
const bundle = {
  _namespace: namespace,
  _path: __dirname,
  _files: [],
  _modules: {},
  _duplicates: {},
};

const entries = readdirSync(__dirname, { withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => d.name)
  .filter((name) => {
    const lower = name.toLowerCase();
    const ext = extname(lower);
    return (ext === ".js" || ext === ".mjs" || ext === ".cjs") && lower !== "index.js";
  });

for (const file of entries) {
  const full = resolve(__dirname, file);
  bundle._files.push(file);

  // Dynamic import of each sibling module
  const mod = await import(pathToFileURL(full).href);

  // Base name without extension, used for aliasing
  const base = basename(file, extname(file));
  bundle._modules[base] = mod;

  // 1) Flatten named exports onto bundle (skip 'default')
  for (const [name, value] of Object.entries(mod)) {
    if (name === "default") continue;
    if (bundle[name] === undefined) {
      bundle[name] = value;
    } else {
      // Capture collisions instead of overwriting (debuggable)
      (bundle._duplicates[name] ??= []).push({ file, value });
    }
  }

  // 2) Per-file friendly alias: PascalCase(filename)
  //    e.g.: metadata.js -> bundle.Metadata
  const aliasKey = toPascal(base);

  // Heuristic to pick an alias target:
  // - prefer default export
  // - else, a function/class whose name matches the alias
  // - else, if only one named export, use it
  // - else, fall back to the entire module namespace
  let aliasTarget = mod.default;
  if (!aliasTarget) {
    const fnEntries = Object.entries(mod).filter(([n, v]) => n !== "default" && typeof v === "function");
    const exact = fnEntries.find(([n]) => n.toLowerCase() === aliasKey.toLowerCase());
    const ends = fnEntries.find(([n]) => n.endsWith(aliasKey));
    aliasTarget =
      exact?.[1] ??
      ends?.[1] ??
      (Object.keys(mod).length === 1 && mod[Object.keys(mod)[0]]);
  }
  bundle[aliasKey] = aliasTarget ?? mod;
}

/**
 * Convert a string to PascalCase (file → File, user_profile → UserProfile).
 * @param {string} s
 * @returns {string}
 * @example
 * toPascal("metadata")         // "Metadata"
 * toPascal("content-metadata") // "ContentMetadata"
 */
function toPascal(s) {
  return String(s)
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .split(/\s+/)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
}

/**
 * Helper that returns an object keyed by this folder’s namespace.
 * Great for quick spreading: `{ ...asNamespace(), ...other }`
 * @returns {Record<string, any>}
 * @example
 * const root = { ...asNamespace() }; // => { [namespace]: bundle }
 */
export function asNamespace() {
  return { [namespace]: bundle };
}

export default bundle;
