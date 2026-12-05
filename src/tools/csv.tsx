"use client";

import Papa from "papaparse";
import { useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { errorText, Field } from "@/components/tool/ui";
import { baseName, download, textBlob } from "@/lib/files";
import { remember } from "@/lib/recent";

type Table = { name: string; head: string[]; rows: string[][] };

function useTable(slug: string) {
  const [table, setTable] = useState<Table>();
  const [error, setError] = useState("");
  async function open(file: File) {
    setError("");
    setTable(undefined);
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("This CSV is larger than 20 MB.");
      const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: true });
      const [head, ...rows] = parsed.data;
      if (!head) throw new Error("The file is empty.");
      const width = rows.reduce((n, r) => Math.max(n, r.length), head.length);
      const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
      setTable({ name: baseName(file.name), head: pad(head).map((h, i) => h || `Column ${i + 1}`), rows: rows.map(pad) });
      remember([file], slug);
    } catch (e) {
      setError(errorText(e));
    }
  }
  const zone = (
    <>
      <DropZone kinds={["csv"]} title="Drop a CSV file" compact={Boolean(table)} onPick={([f]) => open(f)} />
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
    </>
  );
  return { table, setTable, zone };
}

const compare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export function CsvStudio() {
  const { table, setTable, zone } = useTable("csv-studio");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 }>();
  if (!table) return <div className="space-y-4">{zone}</div>;

  const q = query.toLowerCase();
  let rows = q ? table.rows.filter((r) => r.some((c) => c.toLowerCase().includes(q))) : table.rows;
  if (sort) rows = [...rows].sort((a, b) => compare(a[sort.col], b[sort.col]) * sort.dir);
  const edit = (next: string[][]) => setTable({ ...table, rows: next });
  // Cells that start like a formula are prefixed so spreadsheets do not run them.
  const safe = (c: string) => (/^[=+@\t\r]|^-(?!\d)/.test(c) ? `'${c}` : c);
  const records = () => rows.map((r) => Object.fromEntries(table.head.map((h, i) => [h, r[i]])));

  return (
    <div className="space-y-4">
      {zone}
      <p data-result className="font-semibold">{rows.length} of {table.rows.length} rows · {table.head.length} columns</p>
      <input aria-label="Search rows" className="input" placeholder="Search rows" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => edit(table.rows.map((r) => r.map((c) => c.trim())))}>Trim spaces</button>
        <button type="button" className="btn" onClick={() => edit([...new Map(table.rows.map((r) => [JSON.stringify(r), r])).values()])}>Remove duplicates</button>
        <button type="button" className="btn" onClick={() => edit(table.rows.filter((r) => r.some((c) => c.trim())))}>Remove empty rows</button>
        <button type="button" data-run className="btn btn-primary" onClick={() => download(textBlob(Papa.unparse([table.head, ...rows].map((r) => r.map(safe))), "text/csv"), `${table.name}-clean.csv`)}>Export CSV</button>
        <button type="button" className="btn" onClick={() => download(textBlob(JSON.stringify(records(), null, 2), "application/json"), `${table.name}.json`)}>Export JSON</button>
      </div>
      <div className="card max-h-[60vh] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-card">
            <tr>
              {table.head.map((h, i) => (
                <th key={i} aria-sort={sort?.col === i ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className="border-b border-border p-2">
                  <button type="button" className="font-bold" onClick={() => setSort({ col: i, dir: sort?.col === i && sort.dir === 1 ? -1 : 1 })}>{h} {sort?.col === i ? (sort.dir === 1 ? "↑" : "↓") : ""}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{rows.slice(0, 200).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-border p-2">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {rows.length > 200 && <p className="text-sm text-muted-foreground">Showing the first 200 rows. Exports include all matching rows.</p>}
    </div>
  );
}

export function CsvCharts() {
  const { table, zone } = useTable("csv-charts");
  const [label, setLabel] = useState<number>();
  const [value, setValue] = useState<number>();
  const [type, setType] = useState("bar");
  if (!table) return <div className="space-y-4">{zone}</div>;

  // Until a column is picked, chart the first column of numbers against the first column of words.
  const numeric = table.head.map((_, i) => {
    const cells = table.rows.map((r) => r[i].replace(/[,\s]/g, "")).filter(Boolean);
    return cells.length > 0 && cells.filter((c) => Number.isFinite(Number(c))).length >= cells.length * 0.8;
  });
  const last = table.head.length - 1;
  const l = Math.min(label ?? Math.max(0, numeric.indexOf(false)), last);
  const found = numeric.findIndex((yes, i) => yes && i !== l);
  const v = Math.min(value ?? (found < 0 ? 1 : found), last);
  const data = table.rows
    .map((r) => ({ label: r[l], value: Number(r[v].replace(/[,\s]/g, "") || NaN) }))
    .filter((d) => Number.isFinite(d.value))
    .slice(0, 60);
  const W = 800, H = 400, pad = 56;
  const max = Math.max(0, ...data.map((d) => d.value));
  const min = Math.min(0, ...data.map((d) => d.value));
  const y = (n: number) => 16 + (H - pad - 16) * (1 - (n - min) / (max - min || 1));
  const step = (W - pad) / Math.max(1, data.length);
  const x = (i: number) => pad + step * (i + 0.5);
  const column = (title: string, current: number, set: (n: number) => void) => (
    <Field label={title}><select className="input" value={current} onChange={(e) => set(Number(e.target.value))}>{table.head.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></Field>
  );

  return (
    <div className="space-y-4">
      {zone}
      <div className="grid gap-3 sm:grid-cols-3">
        {column("Labels", l, setLabel)}
        {column("Values", v, setValue)}
        <Field label="Chart"><select className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="bar">Bar</option><option value="line">Line</option></select></Field>
      </div>
      {!data.length ? (
        <p role="alert" className="card p-4 text-destructive">That value column has no numbers. Pick another.</p>
      ) : (
        <div data-result>
          <svg id="chart" xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${table.head[v]} by ${table.head[l]}`} className="card w-full !bg-white" fontFamily="sans-serif" fontSize="11" fill="#222">
            {[min, (min + max) / 2, max].map((n, i) => (
              <g key={i}><line x1={pad} x2={W} y1={y(n)} y2={y(n)} stroke="#ddd" /><text x={pad - 6} y={y(n) + 4} textAnchor="end">{Number(n.toPrecision(4))}</text></g>
            ))}
            {type === "line" && <polyline fill="none" stroke="#2f55d4" strokeWidth="2" points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} />}
            {data.map((d, i) => (
              <g key={i}>
                {type === "bar" ? <rect x={x(i) - step * 0.35} width={step * 0.7} y={Math.min(y(d.value), y(0))} height={Math.abs(y(d.value) - y(0))} fill="#2f55d4" /> : <circle cx={x(i)} cy={y(d.value)} r="3" fill="#2f55d4" />}
                <title>{`${d.label}: ${d.value}`}</title>
                {data.length <= 14 && <text x={x(i)} y={H - pad + 18} textAnchor="middle">{d.label.slice(0, 10)}</text>}
              </g>
            ))}
          </svg>
          <button type="button" data-run className="btn mt-3" onClick={() => download(textBlob(new XMLSerializer().serializeToString(document.getElementById("chart")!), "image/svg+xml"), `${table.name}-chart.svg`)}>Download SVG</button>
          {table.rows.length > data.length && <p className="mt-2 text-sm text-muted-foreground">Showing {data.length} numeric rows (up to 60).</p>}
        </div>
      )}
    </div>
  );
}
