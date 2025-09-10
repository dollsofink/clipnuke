// metadata.js
/**
 * @file ContentMetadata — parse, modify, and (re)serialize simple Markdown-ish metadata.
 * @version 1.0.0
 *
 * Supports headings like:
 *   ## Title: Alien Reverie
 *   ### Description:
 *   ### Visual beats:
 *     - bullet 1
 *     - bullet 2
 *   ### SEO keywords:
 *     alpha, beta, gamma
 *   ### Stars
 *     A, B
 *   ### Directors
 *     D1
 *   ### Studios
 *     S1
 *   ### Series Name
 *     Foo Bar
 *
 * Case-insensitive input/output. Fluent API returns `this` to allow chaining.
 */

/**
 * @typedef {Object} ToTextOptions
 * @property {boolean} [showEmpty=false]          Whether to render empty sections.
 * @property {string[]} [order]                   Optional output order (case-insensitive field names).
 * @property {boolean} [bulletUnknown=false]      For unknown array sections, render as bullets instead of CSV.
 * @property {string} [eol="\n"]                  Line ending.
 */

export class ContentMetadata {
  /** @private @type {Record<string, any>} */
  #data = {};

  /** @private */
  static #canonical = new Map(
    Object.entries({
      title: "title",
      description: "description",
      "visualbeats": "visualBeats",
      "visual-beats": "visualBeats",
      "visual beats": "visualBeats",
      "seo keywords": "keywords",
      "seokeywords": "keywords",
      keywords: "keywords",
      stars: "stars",
      directors: "directors",
      studios: "studios",
      "series name": "seriesName",
      seriesname: "seriesName",
      series: "seriesName",
    }).map(([k, v]) => [ContentMetadata.#sig(k), v]),
  );

  /** @private */
  static #labelFor = new Map(
    Object.entries({
      title: "Title",
      description: "Description",
      visualBeats: "Visual beats",
      keywords: "SEO keywords",
      stars: "Stars",
      directors: "Directors",
      studios: "Studios",
      seriesName: "Series Name",
    }),
  );

  /** @private */
  static #listFields = new Set(["visualBeats", "keywords", "stars", "directors", "studios"]);

  // ───────────────────────────── Static Factory & Parsing ─────────────────────────────

  /**
   * Create an instance from a Markdown-ish text block.
   * @param {string} txt
   * @returns {ContentMetadata}
   *
   * @example
   * const meta = ContentMetadata.fromText(fs.readFileSync("meta.txt","utf8"));
   * console.log(meta.title()); // "Alien Reverie"
   */
  static fromText(txt) {
    const inst = new ContentMetadata();
    const sections = ContentMetadata.#parseSections(txt);
    for (const { label, valueLines, inline } of sections) {
      const key = ContentMetadata.#normalizeKey(label);
      const full = ContentMetadata.#coalesce(inline, valueLines);
      inst.#data[key] = ContentMetadata.#postprocessValue(key, full);
    }
    return inst;
  }

  // ─────────────────────────────────── Serialization ──────────────────────────────────

  /**
   * Convert the instance back to the Markdown-ish text format.
   * Title is rendered inline (`## Title: ...`), most others as
   * a header line followed by content.
   *
   * Unknown array sections will render as CSV unless `bulletUnknown` is true.
   *
   * @param {ToTextOptions} [opts]
   * @returns {string}
   *
   * @example
   * const text = meta.toText();
   * fs.writeFileSync("meta.out.txt", text);
   *
   * @example
   * // Custom order & show empty blocks
   * const text2 = meta.toText({
   *   showEmpty: true,
   *   order: ["Title", "Series Name", "Description", "Visual Beats", "SEO Keywords", "Stars", "Directors", "Studios"]
   * });
   */
  toText(opts = {}) {
    const eol = opts.eol ?? "\n";
    const order = (opts.order ?? []).map(ContentMetadata.#normalizeKey);
    const showEmpty = !!opts.showEmpty;
    const bulletUnknown = !!opts.bulletUnknown;

    // Build a list of keys in desired order; include unknowns not listed.
    const keys = [];
    const pushIf = (k) => {
      if (!(k in this.#data)) return;
      if (!showEmpty) {
        if (ContentMetadata.#listFields.has(k) && (!Array.isArray(this.#data[k]) || this.#data[k].length === 0)) return;
        if (!ContentMetadata.#listFields.has(k) && !String(this.#data[k] ?? "").trim()) return;
      }
      keys.push(k);
    };
    if (order.length) {
      // Ordered known keys first
      for (const o of order) pushIf(o);
      // Append remaining present keys
      for (const k of Object.keys(this.#data)) {
        if (!order.includes(k)) pushIf(k);
      }
    } else {
      // Default: Title first, then remaining in a friendly order
      const preferred = ["title", "description", "visualBeats", "keywords", "stars", "directors", "studios", "seriesName"];
      for (const p of preferred) pushIf(p);
      // Unknowns
      for (const k of Object.keys(this.#data)) if (!preferred.includes(k)) pushIf(k);
    }

    const lines = [];

    for (const key of keys) {
      const label = ContentMetadata.#labelFor.get(key) ?? ContentMetadata.#titleCaseFromKey(key);
      const val = this.#data[key];

      if (key === "title") {
        // Inline title: ## Title: X
        const inline = String(val ?? "").trim();
        lines.push(`## ${label}: ${inline}`);
        continue;
      }

      if (key === "description") {
        lines.push(``, `### ${label}:`, String(val ?? "").trim(), ``);
        continue;
      }

      if (key === "visualBeats") {
        const arr = ContentMetadata.#toArray(val);
        lines.push(``, `### ${label}:`);
        if (arr.length === 0 && showEmpty) {
          lines.push(`-`);
        } else {
          for (const item of arr) lines.push(`- ${item}`);
        }
        lines.push(``);
        continue;
      }

      if (key === "keywords") {
        const arr = ContentMetadata.#toArray(val);
        lines.push(``, `### ${label}:`, arr.join(", "), ``);
        continue;
      }

      if (["stars", "directors", "studios", "seriesName"].includes(key)) {
        const content = Array.isArray(val) ? val.join(", ") : String(val ?? "").trim();
        lines.push(``, `### ${label}`, content, ``);
        continue;
      }

      // Unknown sections
      if (Array.isArray(val)) {
        lines.push(``, `### ${label}:`);
        if (bulletUnknown) {
          for (const item of val) lines.push(`- ${item}`);
        } else {
          lines.push(val.join(", "));
        }
        lines.push(``);
      } else {
        lines.push(``, `### ${label}:`, String(val ?? "").trim(), ``);
      }
    }

    // Normalize EOL
    return lines.join("\n").replace(/\n/g, eol).trim() + eol;
  }

  // ─────────────────────────────── Core Accessors ───────────────────────────────

  /**
   * Get a raw value by field name (case-insensitive).
   * Known lists return arrays. Others return strings.
   * @param {string} field
   * @returns {any}
   *
   * @example
   * meta.get("TITLE");          // same as meta.title()
   * meta.get("visual-beats");   // same as meta.visualBeats()
   */
  get(field) { return this.#data[ContentMetadata.#normalizeKey(field)]; }

  /**
   * Set a value by field name (case-insensitive).
   * Arrays are enforced for list fields; others become strings.
   * Fluent: returns this.
   * @param {string} field
   * @param {string|string[]} value
   * @returns {this}
   *
   * @example
   * meta.set("Description", "New desc");
   * meta.set("stars", ["Aiden Valentine", "Anastasia Valentine"]);
   */
  set(field, value) {
    const key = ContentMetadata.#normalizeKey(field);
    const isList = ContentMetadata.#listFields.has(key);
    this.#data[key] = isList ? ContentMetadata.#toArray(value) : String(value ?? "");
    return this;
  }

  /**
   * Append content to a field. Strings append with a newline;
   * lists concatenate and de-duplicate (case-insensitive).
   * Fluent: returns this.
   * @param {string} field
   * @param {string|string[]} value
   * @returns {this}
   *
   * @example
   * meta.append("description", "Another paragraph…");
   * meta.append("keywords", "sci-fi romance, alien aesthetic");
   * meta.append("keywords", ["cosmic love", "sci-fi romance"]); // de-duped
   */
  append(field, value) {
    const key = ContentMetadata.#normalizeKey(field);
    const isList = ContentMetadata.#listFields.has(key);
    if (isList) {
      const now = this.#data[key] ?? [];
      this.#data[key] = ContentMetadata.#uniq(now.concat(ContentMetadata.#toArray(value)));
    } else {
      const now = String(this.#data[key] ?? "");
      const add = String(value ?? "");
      this.#data[key] = now ? `${now}\n${add}` : add;
    }
    return this;
  }

  /**
   * Edit a field with a transformer function.
   * Fluent: returns this.
   * @param {string} field
   * @param {(prev:any)=>any} fn
   * @returns {this}
   *
   * @example
   * meta.edit("description", prev => prev.replace(/foo/gi, "bar"));
   * meta.edit("keywords", arr => arr.filter(k => !/test/i.test(k)));
   */
  edit(field, fn) {
    const key = ContentMetadata.#normalizeKey(field);
    this.#data[key] = fn(this.#data[key]);
    return this;
  }

  /**
   * Clear a field (string => "", arrays => []).
   * Fluent: returns this.
   * @param {string} field
   * @returns {this}
   *
   * @example
   * meta.clear("keywords").clear("Description");
   */
  clear(field) {
    const key = ContentMetadata.#normalizeKey(field);
    this.#data[key] = ContentMetadata.#listFields.has(key) ? [] : "";
    return this;
  }

  /**
   * Return a plain JSON object. Optionally filter to a subset of fields.
   * Field names in `fields` are case-insensitive and can be CSV or array.
   * @param {string|string[]} [fields]
   * @returns {Record<string, any>}
   *
   * @example
   * meta.toJSON(); // all fields
   * meta.toJSON(["TITLE", "visualBeats", "SEO KEYWORDS"]);
   * meta.toJSON("title, keywords");
   */
  toJSON(fields) {
    if (!fields) return JSON.parse(JSON.stringify(this.#data));
    const wanted = Array.isArray(fields)
      ? fields
      : String(fields).split(",").map(s => s.trim()).filter(Boolean);

    const out = {};
    for (const f of wanted) {
      const k = ContentMetadata.#normalizeKey(f);
      if (k in this.#data) out[k] = JSON.parse(JSON.stringify(this.#data[k]));
    }
    return out;
  }

  // ───────────────────────── Convenience Fluent Methods ─────────────────────────

  /**
   * Title getter/setter.
   * @param {string} [v]
   * @returns {this|string}
   * @example meta.title("Alien Reverie");
   * @example console.log(meta.title());
   */
  title(v)        { return v === undefined ? this.get("title")        : this.set("title", v); }

  /**
   * Description getter/setter.
   * @param {string} [v]
   * @returns {this|string}
   * @example meta.description("A moody, cinematic synopsis…");
   * @example console.log(meta.description());
   */
  description(v)  { return v === undefined ? this.get("description")  : this.set("description", v); }

  /**
   * Visual beats getter/setter (array or CSV).
   * @param {string|string[]} [v]
   * @returns {this|string[]}
   * @example meta.visualBeats(["A", "B", "C"]);
   * @example meta.visualBeats("A, B, C");
   * @example console.log(meta.visualBeats());
   */
  visualBeats(v)  { return v === undefined ? this.get("visualBeats")  : this.set("visualBeats", v); }

  /**
   * Keywords getter/setter (array or CSV).
   * @param {string|string[]} [v]
   * @returns {this|string[]}
   * @example meta.keywords("alpha, beta");
   * @example meta.keywords(["alpha", "beta"]);
   */
  keywords(v)     { return v === undefined ? this.get("keywords")     : this.set("keywords", v); }

  /**
   * Stars getter/setter (array or CSV).
   * @param {string|string[]} [v]
   * @returns {this|string[]}
   * @example meta.stars("Aiden Valentine, Anastasia Valentine");
   * @example meta.stars(["Aiden Valentine", "Anastasia Valentine"]);
   */
  stars(v)        { return v === undefined ? this.get("stars")        : this.set("stars", v); }

  /**
   * Directors getter/setter (array or CSV).
   * @param {string|string[]} [v]
   * @returns {this|string[]}
   * @example meta.directors("Aiden Valentine");
   * @example meta.directors(["Aiden Valentine"]);
   */
  directors(v)    { return v === undefined ? this.get("directors")    : this.set("directors", v); }

  /**
   * Studios getter/setter (array or CSV).
   * @param {string|string[]} [v]
   * @returns {this|string[]}
   * @example meta.studios("MoonRaker");
   * @example meta.studios(["MoonRaker"]);
   */
  studios(v)      { return v === undefined ? this.get("studios")      : this.set("studios", v); }

  /**
   * Series name getter/setter.
   * @param {string} [v]
   * @returns {this|string}
   * @example meta.seriesName("Alien Girlfriend Anastasia Valentine");
   * @example console.log(meta.seriesName());
   */
  seriesName(v)   { return v === undefined ? this.get("seriesName")   : this.set("seriesName", v); }

  // ───────────────────────────── Batch List Helpers ─────────────────────────────

  /**
   * Add one or many keywords (CSV or array). De-dupes case-insensitively.
   * @param {string|string[]} items
   * @returns {this}
   * @example meta.addKeywords("sci-fi romance, alien aesthetic");
   * @example meta.addKeywords(["cosmic love", "sci-fi romance"]);
   */
  addKeywords(items)     { return this.#addMany("keywords", items); }

  /**
   * Remove one or many keywords.
   * @param {string|string[]} items
   * @returns {this}
   * @example meta.removeKeywords("alien aesthetic");
   * @example meta.removeKeywords(["cosmic love", "alien aesthetic"]);
   */
  removeKeywords(items)  { return this.#removeMany("keywords", items); }

  /**
   * Clear all keywords.
   * @returns {this}
   * @example meta.clearKeywords();
   */
  clearKeywords()        { return this.clear("keywords"); }

  /** @param {string|string[]} items */ addDirectors(items)    { return this.#addMany("directors", items); }
  /** @param {string|string[]} items */ removeDirectors(items) { return this.#removeMany("directors", items); }
  /** @returns {this} */               clearDirectors()        { return this.clear("directors"); }

  /** @param {string|string[]} items */ addStars(items)        { return this.#addMany("stars", items); }
  /** @param {string|string[]} items */ removeStars(items)     { return this.#removeMany("stars", items); }
  /** @returns {this} */               clearStars()           { return this.clear("stars"); }

  /** @param {string|string[]} items */ addVisualBeats(items)    { return this.#addMany("visualBeats", items); }
  /** @param {string|string[]} items */ removeVisualBeats(items) { return this.#removeMany("visualBeats", items); }
  /** @returns {this} */               clearVisualBeats()       { return this.clear("visualBeats"); }

  /** @param {string|string[]} items */ addStudios(items)       { return this.#addMany("studios", items); }
  /** @param {string|string[]} items */ removeStudios(items)    { return this.#removeMany("studios", items); }
  /** @returns {this} */               clearStudios()           { return this.clear("studios"); }

  // ─────────────────────────────── Generic Sections ───────────────────────────────

  /**
   * Get a fluent, field-specific helper for ANY (even new/unknown) section.
   * Provides `.get()`, `.set()`, `.append()`, `.edit()`, `.clear()`,
   * and for array fields: `.add()`, `.remove()`.
   *
   * @param {string} name A label like "Production Notes" (case-insensitive).
   * @returns {{
   *   key: string,
   *   get(): any,
   *   set(v:string|string[]): any,
   *   append(v:string|string[]): any,
   *   edit(fn:(prev:any)=>any): any,
   *   clear(): any,
   *   add(items:string|string[]): any,
   *   remove(items:string|string[]): any,
   * }}
   *
   * @example
   * meta.section("Production Notes").set("Shot in Tampa; mixed lighting.");
   * meta.section("Production Notes").append("Handheld camera in Act III.");
   * meta.section("Production Notes").edit(prev => prev.toUpperCase());
   * meta.section("Production Notes").clear();
   *
   * @example
   * // Unknown list section:
   * meta.section("Locations").set(["Tampa", "Miami"]);
   * meta.section("Locations").add("Orlando");
   * meta.section("Locations").remove(["Miami"]);
   */
  section(name) {
    const key = ContentMetadata.#normalizeKey(name);
    const self = this;
    return {
      key,
      get() { return self.get(key); },
      set(v) { self.set(key, v); return this; },
      append(v) { self.append(key, v); return this; },
      edit(fn) { self.edit(key, fn); return this; },
      clear() { self.clear(key); return this; },
      add(items) { self.#addMany(key, items); return this; },
      remove(items) { self.#removeMany(key, items); return this; },
    };
  }

  // ──────────────────────────────── Private helpers ────────────────────────────────

  /** @private */ static #sig(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ""); }
  /** @private */ static #toCamelCase(label) {
    return String(label)
      .trim()
      .replace(/\s*[:#]+$/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/i)
      .filter(Boolean)
      .map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1)))
      .join("");
  }
  /** @private */ static #titleCaseFromKey(key) {
    return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
              .replace(/^./, c => c.toUpperCase());
  }
  /** @private */ static #normalizeKey(name) {
    const sig = ContentMetadata.#sig(name);
    if (ContentMetadata.#canonical.has(sig)) return ContentMetadata.#canonical.get(sig);
    const camel = ContentMetadata.#toCamelCase(name);
    ContentMetadata.#canonical.set(sig, camel);
    if (!ContentMetadata.#labelFor.has(camel)) {
      ContentMetadata.#labelFor.set(camel, ContentMetadata.#titleCaseFromKey(camel));
    }
    return camel;
  }
  /** @private */ static #parseSections(txt) {
    const lines = String(txt).replace(/\r\n?/g, "\n").split("\n");
    const hRe = /^(#{2,6})\s*([^\n:]+?)(?:\s*:\s*(.*))?$/; // ## Label: inline | ### Label
    /** @type {Array<{label:string, inline?:string, valueLines:string[]}>} */
    const out = [];
    let curr = null;
    const flush = () => { if (curr) { out.push(curr); curr = null; } };

    for (const raw of lines) {
      const line = raw.trimEnd();
      const m = line.match(hRe);
      if (m) {
        flush();
        const [, , label, inline] = m;
        curr = { label: label.trim(), inline: inline?.trim(), valueLines: [] };
        continue;
      }
      if (!curr) continue;
      curr.valueLines.push(line);
    }
    flush();
    return out;
  }
  /** @private */ static #coalesce(inline, valueLines) {
    const body = valueLines.join("\n").trim();
    if (inline && body) return `${inline}\n${body}`.trim();
    return (inline || body || "").trim();
  }
  /** @private */ static #postprocessValue(key, raw) {
    const text = (raw ?? "").trim();

    if (key === "visualBeats") {
      const bullets = text
        .split("\n")
        .map(l => l.replace(/^\s*[-*]\s+/, "").trim())
        .filter(Boolean);
      return bullets.length ? bullets : ContentMetadata.#splitCSV(text);
    }
    if (key === "keywords") return ContentMetadata.#splitCSV(text);
    if (["stars", "directors", "studios"].includes(key)) return ContentMetadata.#splitCSV(text);

    return text;
  }
  /** @private */ static #splitCSV(s) {
    const parts = String(s)
      .replace(/\.\s*$/, "")
      .split(/,|\n/)
      .map(x => x.trim())
      .filter(Boolean);
    const seen = new Set();
    const out = [];
    for (const p of parts) {
      const sig = ContentMetadata.#sig(p);
      if (!seen.has(sig)) { seen.add(sig); out.push(p); }
    }
    return out;
  }
  /** @private */ static #toArray(input) {
    if (Array.isArray(input)) return input;
    if (input == null) return [];
    return ContentMetadata.#splitCSV(String(input));
  }
  /** @private */ static #uniq(arr) {
    const seen = new Set(); const out = [];
    for (const v of arr) {
      const sig = ContentMetadata.#sig(v);
      if (!seen.has(sig)) { seen.add(sig); out.push(v); }
    }
    return out;
  }

  /** @private */ #addMany(field, items) {
    const key = ContentMetadata.#normalizeKey(field);
    const now = this.#data[key] ?? [];
    this.#data[key] = ContentMetadata.#uniq(now.concat(ContentMetadata.#toArray(items)));
    return this;
  }
  /** @private */ #removeMany(field, items) {
    const key = ContentMetadata.#normalizeKey(field);
    const rm = new Set(ContentMetadata.#toArray(items).map(ContentMetadata.#sig));
    const now = this.#data[key] ?? [];
    this.#data[key] = now.filter(v => !rm.has(ContentMetadata.#sig(v)));
    return this;
  }
}

/* ───────────────────────────── Example Usage (all features) ─────────────────────────────

import fs from "node:fs";
import { ContentMetadata } from "./metadata.js";

const txt = `## Title: Alien Reverie

### Description:
Anastasia Valentine stood in the dim light of the makeshift living room, her radiant almond-brown skin catching glimmers of light from the half-lit space...

### Visual beats:
- Anastasia’s luxurious black curls framing her radiant brown skin and eyes twinkling with secrets.
- Aiden at his sleek desk, fingers hovering above the computer, tension palpable in the air.

### SEO keywords:
alien romance, interstellar love story, cosmic connection

### Stars
Aiden Valentine, Anastasia Valentine

### Directors
Aiden Valentine

### Studios
MoonRaker

### Series Name
Alien Girlfriend Anastasia Valentine
`;

const meta = ContentMetadata.fromText(txt);

// Fluent getters/setters (case-insensitive):
meta.title("Alien Reverie")
    .description(meta.description() + "\nAdditional note.")
    .visualBeats(["Beat A", "Beat B"])
    .keywords("alpha, beta")
    .stars(["Aiden Valentine", "Anastasia Valentine"])
    .directors("Aiden Valentine")
    .studios("MoonRaker")
    .seriesName("Alien Girlfriend Anastasia Valentine");

// Append/edit/clear:
meta.append("Description", "Appended paragraph.")
    .edit("description", s => s.replace(/Additional note\./, "Edited note."))
    .clear("nonexistent-won't-throw"); // creates empty string if later used

// List helpers: add/remove/clear (CSV or arrays)
meta.addKeywords("gamma, delta").removeKeywords(["beta"]).clearStars().addStars("Aiden Valentine");
meta.addDirectors(["Jane Doe"]).removeDirectors("Aiden Valentine");
meta.addVisualBeats("Beat C").removeVisualBeats(["Beat A"]);
meta.addStudios(["MoonRaker", "DeathRay"]).removeStudios("MoonRaker");

// Generic sections (new/unknown):
meta.section("Production Notes").set("Shot in Tampa; mixed lighting.")
    .append("Handheld camera in Act III.")
    .edit(prev => prev.toUpperCase());
meta.section("Locations").set(["Tampa", "Miami"]).add("Orlando").remove("Miami");

// JSON (all vs. subset):
console.log(meta.toJSON());
console.log(meta.toJSON(["TITLE", "visual-beats", "SEO KEYWORDS"]));

// Text round-trip:
const out = meta.toText({ showEmpty: false, order: ["Title", "Series Name", "Description", "Visual Beats", "SEO Keywords", "Stars", "Directors", "Studios", "Production Notes", "Locations"] });
fs.writeFileSync("meta.out.txt", out);

*/
