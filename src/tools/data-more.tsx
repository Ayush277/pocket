"use client";

import { useMemo, useState } from "react";
import { stringify } from "yaml";
import { ReportTable } from "@/components/tool/Table";
import { CopyButton, Field } from "@/components/tool/ui";
import { baseName } from "@/lib/files";
import { asNumber, column, csvOutput, parseTable, readTable, toCsv } from "@/lib/table";
import { define } from "./define";

const csv = { kinds: ["csv"], title: "Drop a CSV file" };
const round = (n: number) => (Number.isInteger(n) ? n : Number(n.toFixed(4)));

function profile(values: string[]) {
  const filled = values.filter((v) => v.trim());
  const numbers = filled.map(asNumber).filter(Number.isFinite).sort((a, b) => a - b);
  const numeric = filled.length > 0 && numbers.length === filled.length;
  const isDate = !numeric && filled.length > 0 && filled.every((v) => /^\d{4}-\d{2}-\d{2}|^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(v));
  const mid = numbers.length >> 1;
  return {
    type: !filled.length ? "Empty" : numeric ? "Number" : isDate ? "Date" : "Text",
    filled: filled.length,
    missing: values.length - filled.length,
    unique: new Set(filled).size,
    min: numeric ? round(numbers[0]) : "",
    max: numeric ? round(numbers.at(-1)!) : "",
    mean: numeric ? round(numbers.reduce((a, b) => a + b, 0) / numbers.length) : "",
    median: numeric ? round(numbers.length % 2 ? numbers[mid] : (numbers[mid - 1] + numbers[mid]) / 2) : "",
  };
}

const flat = (value: unknown, prefix = "", out: Record<string, string> = {}) => {
  if (value && typeof value === "object" && !Array.isArray(value)) for (const [k, v] of Object.entries(value)) flat(v, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix || "value"] = value === null || value === undefined ? "" : Array.isArray(value) ? JSON.stringify(value) : String(value);
  return out;
};

const parseJson = (text: string) => {
  try {
    return JSON.parse(text) as unknown;
  } catch (e) {
    throw new Error(`Not valid JSON: ${(e as Error).message}`);
  }
};

const xmlName = (k: string) => k.replace(/[^\w.-]/g, "_").replace(/^(?![A-Za-z_])/, "_");
const xmlText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toXml = (v: unknown, tag: string, depth = 0): string => {
  const pad = "  ".repeat(depth);
  if (Array.isArray(v)) return v.map((x) => toXml(x, tag, depth)).join("\n");
  if (v && typeof v === "object") return `${pad}<${tag}>\n${Object.entries(v).map(([k, x]) => toXml(x, xmlName(k), depth + 1)).join("\n")}\n${pad}</${tag}>`;
  return `${pad}<${tag}>${xmlText(v === null ? "" : String(v))}</${tag}>`;
};

function types(value: unknown, name = "Root") {
  const out: string[] = [];
  const of = (v: unknown, label: string): string => {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      const kinds = [...new Set(v.slice(0, 50).map((x) => of(x, `${label}Item`)))];
      return kinds.length === 0 ? "unknown[]" : kinds.length === 1 ? `${kinds[0]}[]` : `(${kinds.join(" | ")})[]`;
    }
    if (typeof v === "object") {
      const lines = Object.entries(v).map(([k, x]) => `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${of(x, k.replace(/(^|[^A-Za-z0-9]+)([a-z0-9])/gi, (_, __, c) => c.toUpperCase()) || "Item")};`);
      let id = label.replace(/^./, (c) => c.toUpperCase()).replace(/[^\w]/g, "");
      const body = `{\n${lines.join("\n")}\n}`;
      const existing = out.find((o) => o.endsWith(body));
      if (existing) return existing.split(" ")[2];
      for (let n = 2; out.some((o) => o.startsWith(`export type ${id} `)); n++) id = id.replace(/\d*$/, String(n));
      out.push(`export type ${id} = ${body}`);
      return id;
    }
    return typeof v;
  };
  const root = of(value, name);
  if (root !== name) out.push(`export type ${name}Value = ${root};`);
  return out.join("\n\n");
}

function Node({ name, value, path, open }: { name: string; value: unknown; path: string; open?: boolean }) {
  const [expanded, setExpanded] = useState(Boolean(open));
  const branch = value !== null && typeof value === "object";
  if (!branch)
    return (
      <div className="flex gap-2 py-0.5 pl-5">
        <button type="button" className="shrink-0 font-medium hover:underline" title={`Copy path ${path}`} onClick={() => navigator.clipboard.writeText(path)}>{name}:</button>
        <span className="break-all text-muted-foreground">{JSON.stringify(value)}</span>
      </div>
    );
  const entries = Object.entries(value as object);
  return (
    <div>
      <button type="button" aria-expanded={expanded} className="flex gap-2 py-0.5 text-left font-medium" onClick={() => setExpanded(!expanded)}>
        <span className="w-3">{expanded ? "▾" : "▸"}</span> {name} <span className="font-normal text-muted-foreground">{Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`}</span>
      </button>
      {expanded && (
        <div className="ml-1.5 border-l pl-2">
          {entries.slice(0, 200).map(([k, v]) => <Node key={k} name={k} value={v} path={Array.isArray(value) ? `${path}[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`} />)}
          {entries.length > 200 && <p className="pl-5 text-muted-foreground">…{entries.length - 200} more</p>}
        </div>
      )}
    </div>
  );
}

function Explorer() {
  const [text, setText] = useState('{"team":{"name":"Pocket","members":[{"name":"Ada","active":true},{"name":"Lin","active":false}]}}');
  const [query, setQuery] = useState("");
  const parsed = useMemo(() => {
    try {
      return { value: JSON.parse(text) as unknown };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [text]);
  const found = useMemo(() => {
    if (!query.trim() || parsed.value === undefined) return [];
    const hits: [string, string][] = [];
    const walk = (v: unknown, path: string, key: string) => {
      if (hits.length >= 100) return;
      if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, `${path}.${k}`, k));
      else if (`${key} ${v}`.toLowerCase().includes(query.toLowerCase())) hits.push([path, String(v)]);
    };
    walk(parsed.value, "$", "");
    return hits;
  }, [parsed, query]);
  return (
    <div className="space-y-4">
      <Field label="JSON"><textarea name="input" rows={7} spellCheck={false} className="input font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <label className="btn w-fit">Open a file<input type="file" hidden accept=".json,application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f && f.size < 5e6) setText(await f.text()); }} /></label>
      <input aria-label="Search keys and values" className="input" placeholder="Search keys and values" value={query} onChange={(e) => setQuery(e.target.value)} />
      {parsed.error ? (
        <p role="alert" className="card p-4 text-destructive">Not valid JSON: {parsed.error}</p>
      ) : (
        <div data-result className="card max-h-[28rem] overflow-auto p-3 font-mono text-sm">
          {query.trim() ? (
            found.length ? found.map(([p, v]) => <p key={p}><span className="font-medium">{p}</span> <span className="text-muted-foreground">{v}</span></p>) : <p>No matches.</p>
          ) : (
            <Node name="$" value={parsed.value} path="$" open />
          )}
        </div>
      )}
      <p className="text-sm text-muted-foreground">Click a key to copy its path.</p>
      <CopyButton text={text} label="Copy JSON" />
    </div>
  );
}

export default {
  "json-explorer": Explorer,
  ...Object.fromEntries([
    define({
      slug: "csv-analyzer",
      files: csv,
      action: "Analyse",
      async run({ files: [f] }) {
        const t = await readTable(f);
        const rows = t.head.map((h, i) => {
          const p = profile(t.rows.map((r) => r[i]));
          return [h, p.type, p.filled, p.missing, p.unique, p.min, p.max, p.mean, p.median];
        });
        return { node: <ReportTable head={["Column", "Type", "Filled", "Missing", "Unique", "Min", "Max", "Mean", "Median"]} rows={rows} note={`${t.rows.length} rows · ${t.head.length} columns`} /> };
      },
    }),
    define({
      slug: "csv-cleaner",
      files: csv,
      action: "Clean",
      fields: [
        { key: "trim", label: "Trim and collapse spaces", type: "checkbox", value: true },
        { key: "empty", label: "Remove empty rows and columns", type: "checkbox", value: true },
        { key: "dupes", label: "Remove duplicate rows", type: "checkbox", value: true },
        { key: "headers", label: "Tidy headers (snake_case)", type: "checkbox", value: false },
        { key: "case", label: "Change text case", type: "select", value: "", options: [["", "Keep"], ["lower", "lowercase"], ["upper", "UPPERCASE"], ["title", "Title Case"]] },
      ],
      async run({ files: [f], values }) {
        let { head, rows } = await readTable(f);
        const before = rows.length;
        if (values.trim) rows = rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim()));
        if (values.case) rows = rows.map((r) => r.map((c) => (values.case === "lower" ? c.toLowerCase() : values.case === "upper" ? c.toUpperCase() : c.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()))));
        if (values.empty) {
          rows = rows.filter((r) => r.some((c) => c.trim()));
          const keep = head.map((_, i) => rows.some((r) => r[i].trim()));
          head = head.filter((_, i) => keep[i]);
          rows = rows.map((r) => r.filter((_, i) => keep[i]));
        }
        if (values.dupes) rows = [...new Map(rows.map((r) => [JSON.stringify(r), r])).values()];
        if (values.headers) head = head.map((h) => h.trim().replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "").toLowerCase());
        return { files: [csvOutput(`${baseName(f.name)}-clean.csv`, { head, rows })], note: `${before} → ${rows.length} rows` };
      },
    }),
    define({
      slug: "duplicate-finder",
      files: csv,
      action: "Find duplicates",
      fields: [{ key: "column", label: "Column to compare (blank for whole rows)", type: "text", value: "" }],
      async run({ files: [f], values }) {
        const t = await readTable(f);
        const at = String(values.column).trim() ? column(t.head, String(values.column)) : -1;
        const groups = new Map<string, number[]>();
        t.rows.forEach((r, i) => {
          const key = at < 0 ? JSON.stringify(r.map((c) => c.trim().toLowerCase())) : r[at].trim().toLowerCase();
          if (key) groups.set(key, [...(groups.get(key) ?? []), i]);
        });
        const dupes = [...groups.values()].filter((g) => g.length > 1);
        if (!dupes.length) return { note: "No duplicates found." };
        const rows = dupes.flatMap((g, n) => g.map((i) => [n + 1, i + 2, ...t.rows[i]]));
        return {
          node: <ReportTable head={["Group", "Line", ...t.head]} rows={rows} note={`${dupes.length} groups of duplicates`} />,
          files: [csvOutput(`${baseName(f.name)}-unique.csv`, { head: t.head, rows: t.rows.filter((_, i) => !dupes.some((g) => g.indexOf(i) > 0)) })],
          note: "Download keeps the first row of each group",
        };
      },
    }),
    define({
      slug: "missing-values",
      files: csv,
      action: "Check and fill",
      fields: [
        { key: "fill", label: "Fill missing cells with", type: "select", value: "report", options: [["report", "Nothing (report only)"], ["text", "A fixed value"], ["previous", "The value above"], ["mean", "Column mean"], ["median", "Column median"], ["drop", "Remove rows with gaps"]] },
        { key: "value", label: "Fixed value", type: "text", value: "N/A" },
      ],
      async run({ files: [f], values }) {
        const t = await readTable(f);
        const gaps = t.head.map((h, i) => [h, t.rows.filter((r) => !r[i].trim()).length] as [string, number]);
        const report = <ReportTable head={["Column", "Missing", "Share"]} rows={gaps.map(([h, n]) => [h, n, `${t.rows.length ? ((n / t.rows.length) * 100).toFixed(1) : 0}%`])} />;
        if (values.fill === "report") return { node: report };
        let rows = t.rows.map((r) => [...r]);
        if (values.fill === "drop") rows = rows.filter((r) => r.every((c) => c.trim()));
        else
          t.head.forEach((_, i) => {
            const p = profile(t.rows.map((r) => r[i]));
            const fixed = values.fill === "mean" ? String(p.mean) : values.fill === "median" ? String(p.median) : values.fill === "text" ? String(values.value) : "";
            rows.forEach((r, n) => {
              if (!r[i].trim()) r[i] = values.fill === "previous" ? (rows[n - 1]?.[i] ?? "") : fixed;
            });
          });
        return { node: report, files: [csvOutput(`${baseName(f.name)}-filled.csv`, { head: t.head, rows })] };
      },
    }),
    define({
      slug: "column-splitter",
      files: csv,
      action: "Split column",
      fields: [
        { key: "column", label: "Column (name or number)", type: "text", value: "1" },
        { key: "by", label: "Split at", type: "text", value: " " },
        { key: "names", label: "New column names, separated by commas", type: "text", value: "" },
        { key: "keep", label: "Keep the original column", type: "checkbox", value: false },
      ],
      async run({ files: [f], values }) {
        const t = await readTable(f);
        const at = column(t.head, String(values.column));
        const by = String(values.by).replace(/\\t/g, "\t");
        if (!by) throw new Error("Enter the character to split at.");
        // Splitting at spaces treats a run of them as one, so padding never makes empty columns.
        const parts = t.rows.map((r) => (by.trim() ? r[at].split(by).map((p) => p.trim()) : r[at].trim().split(by === " " ? /\s+/ : by)));
        const count = Math.min(20, parts.reduce((n, p) => Math.max(n, p.length), 1));
        const names = String(values.names).split(",").map((s) => s.trim());
        const added = Array.from({ length: count }, (_, i) => names[i] || `${t.head[at]} ${i + 1}`);
        const splice = (row: string[], extra: string[]) => [...row.slice(0, at), ...(values.keep ? [row[at]] : []), ...extra, ...row.slice(at + 1)];
        const rows = t.rows.map((r, n) => splice(r, Array.from({ length: count }, (_, i) => (i === count - 1 ? parts[n].slice(i).join(by) : (parts[n][i] ?? "")))));
        return { files: [csvOutput(`${baseName(f.name)}-split.csv`, { head: splice(t.head, added), rows })], note: `${count} columns` };
      },
    }),
    define({
      slug: "json-converter",
      files: { kinds: ["json", "csv", "text"], title: "Open a JSON or CSV file, or paste below" },
      input: { label: "Input", sample: '[{"name":"Ada","born":1815},{"name":"Alan","born":1912}]' },
      live: true,
      fields: [{ key: "to", label: "Convert", type: "select", value: "csv", options: [["csv", "JSON to CSV"], ["tsv", "JSON to TSV"], ["yaml", "JSON to YAML"], ["xml", "JSON to XML"], ["ts", "JSON to TypeScript types"], ["lines", "JSON to JSON Lines"], ["json", "CSV to JSON"]] }],
      run({ text, values }) {
        if (values.to === "json") {
          const t = parseTable(text);
          return { text: JSON.stringify(t.rows.map((r) => Object.fromEntries(t.head.map((h, i) => [h, r[i]]))), null, 2), textName: "data.json" };
        }
        const data = parseJson(text);
        let list = Array.isArray(data) ? data : [data];
        if (values.to === "yaml") return { text: stringify(data), textName: "data.yaml" };
        if (values.to === "xml") return { text: `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(Array.isArray(data) ? { item: data } : data, "root")}`, textName: "data.xml" };
        if (values.to === "ts") return { text: types(data), textName: "types.ts" };
        if (values.to === "lines") return { text: list.map((x) => JSON.stringify(x)).join("\n"), textName: "data.jsonl" };
        // A response such as {"users": [...], "total": 2} means the list inside it, not one very wide row.
        let from = "";
        if (!Array.isArray(data) && data && typeof data === "object") {
          const inside = Object.entries(data).filter(([, v]) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === "object" && !Array.isArray(x)));
          if (inside.length === 1) [from, list] = inside[0] as [string, unknown[]];
        }
        const records = list.map((x) => flat(x));
        const head = [...new Set(records.flatMap(Object.keys))];
        const csvText = toCsv({ head, rows: records.map((r) => head.map((h) => r[h] ?? "")) });
        const note = from ? `Rows come from "${from}". Other top-level values are not included.` : undefined;
        if (values.to === "tsv") return { text: [head, ...records.map((r) => head.map((h) => (r[h] ?? "").replace(/[\t\n]/g, " ")))].map((r) => r.join("\t")).join("\n"), textName: "data.tsv", note };
        return { text: csvText, textName: "data.csv", note };
      },
    }),
  ]),
};
