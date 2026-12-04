"use client";

import { useState } from "react";
import { format as formatSql } from "sql-formatter";
import { parseAllDocuments, parse, stringify } from "yaml";
import { Stats } from "@/components/tool/Stats";
import { CopyButton, Field } from "@/components/tool/ui";
import { randomIndex } from "@/lib/random";
import { define } from "./define";

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const algorithms: [string, string][] = [["SHA-256", "SHA-256"], ["SHA-1", "SHA-1 (not for security)"], ["SHA-384", "SHA-384"], ["SHA-512", "SHA-512"]];

function relative(ms: number) {
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31557600000], ["month", 2629800000], ["day", 86400000], ["hour", 3600000], ["minute", 60000], ["second", 1000]];
  const diff = ms - Date.now();
  const [unit, size] = units.find(([, s]) => Math.abs(diff) >= s) ?? units[5];
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(diff / size), unit);
}

function yamlError(e: unknown): never {
  throw new Error(`Not valid YAML: ${(e as Error).message}`);
}

export const patterns: [string, string, string][] = [
  ["Email address", String.raw`[\w.+-]+@[\w-]+(\.[\w-]+)+`, "g"],
  ["Web address", String.raw`https?://[^\s<>"']+`, "g"],
  ["IPv4 address", String.raw`\b((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)\b`, "g"],
  ["Date (YYYY-MM-DD)", String.raw`\b\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b`, "g"],
  ["Time (24 hour)", String.raw`\b([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?\b`, "g"],
  ["Hex colour", String.raw`#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b`, "g"],
  ["UUID", String.raw`\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b`, "gi"],
  ["URL slug", String.raw`^[a-z0-9]+(-[a-z0-9]+)*$`, "m"],
  ["Integer or decimal", String.raw`-?\d+(\.\d+)?`, "g"],
  ["Indian PIN code", String.raw`\b[1-9]\d{5}\b`, "g"],
  ["US ZIP code", String.raw`\b\d{5}(-\d{4})?\b`, "g"],
  ["Phone number (loose)", String.raw`\+?\d[\d ().-]{7,}\d`, "g"],
  ["HTML tag", String.raw`</?[a-z][^>]*>`, "gi"],
  ["Hashtag", String.raw`#[\p{L}\p{N}_]+`, "gu"],
  ["Repeated word", String.raw`\b(\w+)\s+\1\b`, "gi"],
  ["Trailing spaces", String.raw`[ \t]+$`, "gm"],
  ["Strong password (8+, mixed)", String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$`, "m"],
  ["Semantic version", String.raw`\b\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?\b`, "g"],
];

function RegexLibrary() {
  const [query, setQuery] = useState("");
  const [sample, setSample] = useState("Mail ada@example.com on 2026-12-05 about #release 2.1.0 at https://example.com");
  return (
    <div className="space-y-4">
      <input aria-label="Search patterns" className="input" placeholder="Search patterns" value={query} onChange={(e) => setQuery(e.target.value)} />
      <Field label="Try against this text"><textarea name="input" rows={3} className="input font-mono text-sm" value={sample} onChange={(e) => setSample(e.target.value)} /></Field>
      <ul data-result className="space-y-2">
        {patterns.filter(([n]) => n.toLowerCase().includes(query.toLowerCase())).map(([name, source, flags]) => {
          // These patterns are fixed and short, and the sample is capped, so matching here is safe.
          const matches = sample.slice(0, 2000).match(new RegExp(source, flags.includes("g") ? flags : `${flags}g`)) ?? [];
          return (
            <li key={name} className="card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{name}</span><CopyButton text={`/${source}/${flags}`} /></div>
              <code className="mt-1 block break-all text-sm text-muted-foreground">/{source}/{flags}</code>
              <p className="mt-1 break-all text-sm">{matches.length ? `Matches: ${matches.slice(0, 5).join(" · ")}` : "No match in the sample"}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default {
  "regex-library": RegexLibrary,
  ...Object.fromEntries([
    define({
      slug: "url-encoder",
      input: { label: "Text", sample: "https://example.com/search?q=hello world&lang=हिन्दी" },
      live: true,
      fields: [{ key: "mode", label: "Do", type: "select", value: "component", options: [["component", "Encode a value"], ["url", "Encode a whole address"], ["decode", "Decode"]] }],
      run({ text, values }) {
        try {
          return { text: values.mode === "decode" ? decodeURIComponent(text.replace(/\+/g, " ")) : values.mode === "url" ? encodeURI(text) : encodeURIComponent(text) };
        } catch {
          throw new Error("This text has an incomplete or invalid % sequence.");
        }
      },
    }),
    define({
      slug: "html-entity-encoder",
      input: { label: "Text", sample: '<a href="x">Fish & chips ©</a>' },
      live: true,
      fields: [{ key: "mode", label: "Do", type: "select", value: "encode", options: [["encode", "Encode"], ["all", "Encode, including non-ASCII"], ["decode", "Decode"]] }],
      run({ text, values }) {
        if (values.mode === "decode") {
          const parser = new DOMParser();
          return { text: text.replace(/&(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, (entity) => parser.parseFromString(entity, "text/html").body.textContent ?? entity) };
        }
        let out = text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
        if (values.mode === "all") out = out.replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`);
        return { text: out };
      },
    }),
    define({
      slug: "hash-generator",
      files: { kinds: ["any"], min: 0, title: "Optional: choose a file to hash" },
      fields: [{ key: "text", label: "Text (ignored when a file is chosen)", type: "textarea", value: "" }],
      action: "Hash",
      note: "MD5 is not offered. To store passwords use a dedicated password hash, not these.",
      async run({ files: [file], values }) {
        if (file && file.size > 500 * 1024 * 1024) throw new Error("Files up to 500 MB can be hashed.");
        if (!file && !values.text) throw new Error("Enter text or choose a file.");
        const data = file ? await file.arrayBuffer() : new TextEncoder().encode(String(values.text));
        const lines = await Promise.all(algorithms.map(async ([a]) => `${a}: ${hex(await crypto.subtle.digest(a, data))}`));
        return { text: lines.join("\n"), textName: "hashes.txt" };
      },
    }),
    define({
      slug: "hmac-generator",
      fields: [
        { key: "message", label: "Message", type: "textarea", value: "" },
        { key: "secret", label: "Secret key", type: "password", value: "" },
        { key: "algorithm", label: "Algorithm", type: "select", value: "SHA-256", options: algorithms },
        { key: "format", label: "Output", type: "select", value: "hex", options: [["hex", "Hex"], ["b64", "Base64"]] },
      ],
      action: "Sign",
      async run({ values }) {
        if (!values.secret) throw new Error("Enter a secret key.");
        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey("raw", encoder.encode(String(values.secret)), { name: "HMAC", hash: String(values.algorithm) }, false, ["sign"]);
        const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(String(values.message)));
        return { text: values.format === "hex" ? hex(mac) : b64(mac) };
      },
    }),
    define({
      slug: "nano-id-generator",
      fields: [
        { key: "length", label: "Length", type: "range", value: 21, min: 4, max: 64 },
        { key: "count", label: "How many", type: "number", value: 10, min: 1, max: 1000 },
        { key: "alphabet", label: "Alphabet", type: "text", value: "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict" },
      ],
      action: "Generate",
      run({ values }) {
        const alphabet = [...new Set(String(values.alphabet))];
        if (alphabet.length < 2) throw new Error("Use at least two different characters.");
        const count = Math.min(1000, Math.max(1, Math.floor(Number(values.count) || 1)));
        const one = () => Array.from({ length: Number(values.length) }, () => alphabet[randomIndex(alphabet.length)]).join("");
        return { text: Array.from({ length: count }, one).join("\n"), textName: "ids.txt" };
      },
    }),
    define({
      slug: "timestamp-converter",
      fields: [{ key: "value", label: "Unix time or date (blank for now)", type: "text", value: "" }],
      live: true,
      run({ values }) {
        const raw = String(values.value).trim();
        let ms = Date.now();
        if (/^-?\d+(\.\d+)?$/.test(raw)) {
          const n = Number(raw);
          const size = Math.abs(n);
          ms = size < 1e11 ? n * 1000 : size < 1e14 ? n : size < 1e17 ? n / 1000 : n / 1e6;
        } else if (raw) ms = Date.parse(raw);
        const date = new Date(ms);
        if (Number.isNaN(date.getTime())) throw new Error("Not a time I understand. Try 1765000000 or 2026-12-05T10:30:00Z.");
        return {
          node: <Stats data={{ "Seconds": Math.floor(ms / 1000), "Milliseconds": Math.floor(ms), "UTC": date.toUTCString(), "ISO 8601": date.toISOString(), "Local": date.toLocaleString(), "Time zone": Intl.DateTimeFormat().resolvedOptions().timeZone, "Relative": relative(ms), "Weekday": date.toLocaleDateString("en", { weekday: "long" }) }} />,
        };
      },
    }),
    define({
      slug: "sql-formatter",
      files: { kinds: ["text", "any"], title: "Open a .sql file, or paste below" },
      input: { label: "SQL", sample: "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = true group by u.id, u.name order by orders desc limit 10;" },
      live: true,
      fields: [
        { key: "dialect", label: "Dialect", type: "select", value: "sql", options: [["sql", "Standard"], ["postgresql", "PostgreSQL"], ["mysql", "MySQL"], ["sqlite", "SQLite"], ["bigquery", "BigQuery"], ["transactsql", "SQL Server"], ["plsql", "Oracle"]] },
        { key: "case", label: "Keywords", type: "select", value: "upper", options: [["upper", "UPPERCASE"], ["lower", "lowercase"], ["preserve", "Keep"]] },
        { key: "minify", label: "Minify onto one line", type: "checkbox", value: false },
      ],
      run({ text, values }) {
        let out: string;
        try {
          out = formatSql(text, { language: values.dialect as "sql", keywordCase: values.case as "upper" });
        } catch (e) {
          throw new Error(`This SQL could not be parsed: ${(e as Error).message.split("\n")[0]}`);
        }
        // Collapse whitespace outside quoted text and drop line comments, which would swallow the rest of the line.
        if (values.minify) out = out.replace(/('(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`)|--[^\n]*|\s+/g, (m, quoted) => quoted ?? (m.startsWith("--") ? "" : " ")).replace(/ {2,}/g, " ").trim();
        return { text: out, textName: "query.sql" };
      },
    }),
    define({
      slug: "yaml-formatter",
      files: { kinds: ["text", "any"], title: "Open a YAML file, or paste below" },
      input: { label: "YAML", sample: "name: pocket\nitems: [a, b]\nnested: {on: true,   count: 3}" },
      live: true,
      fields: [{ key: "indent", label: "Indent", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"]] }],
      note: "Comments are kept.",
      run({ text, values }) {
        const docs = parseAllDocuments(text);
        const list = Array.isArray(docs) ? docs : [];
        const bad = list.flatMap((d) => d.errors)[0];
        if (bad) yamlError(bad);
        return { text: list.map((d) => d.toString({ indent: Number(values.indent), flowCollectionPadding: false })).join(""), textName: "formatted.yaml" };
      },
    }),
    define({
      slug: "yaml-json-converter",
      files: { kinds: ["text", "json", "any"], title: "Open a YAML or JSON file, or paste below" },
      input: { label: "Input", sample: "name: pocket\ntags:\n  - local\n  - private" },
      live: true,
      fields: [{ key: "to", label: "Convert", type: "select", value: "json", options: [["json", "YAML to JSON"], ["yaml", "JSON to YAML"]] }],
      run({ text, values }) {
        if (values.to === "yaml") {
          try {
            return { text: stringify(JSON.parse(text)), textName: "data.yaml" };
          } catch (e) {
            throw new Error(`Not valid JSON: ${(e as Error).message}`);
          }
        }
        try {
          return { text: JSON.stringify(parse(text), null, 2), textName: "data.json" };
        } catch (e) {
          yamlError(e);
        }
      },
    }),
  ]),
};
