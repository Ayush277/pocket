import Papa from "papaparse";
import { textBlob, type Output } from "./files";

export type Table = { head: string[]; rows: string[][] };

export function parseTable(text: string): Table {
  const [head, ...rows] = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true }).data;
  if (!head) throw new Error("There is no data.");
  const width = rows.reduce((n, r) => Math.max(n, r.length), head.length);
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  return { head: pad(head).map((h, i) => h.trim() || `Column ${i + 1}`), rows: rows.map(pad) };
}

export async function readTable(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error("This file is larger than 20 MB.");
  return parseTable(await file.text());
}

// Cells that start like a formula are prefixed so spreadsheets do not run them.
export const safeCell = (c: string) => (/^[=+@\t\r]|^-(?!\d)/.test(c) ? `'${c}` : c);

export const toCsv = ({ head, rows }: Table) => Papa.unparse([head, ...rows].map((r) => r.map(safeCell)));
export const csvOutput = (name: string, table: Table): Output => ({ name, blob: textBlob(toCsv(table), "text/csv") });

export function column(head: string[], input: string) {
  const wanted = input.trim().toLowerCase();
  if (!wanted) throw new Error(`Name a column: ${head.join(", ")}`);
  let i = head.findIndex((h) => h.trim().toLowerCase() === wanted);
  if (i < 0 && /^\d+$/.test(wanted)) i = Number(wanted) - 1;
  if (i < 0 || i >= head.length) throw new Error(`No column "${input}". Columns are: ${head.join(", ")}`);
  return i;
}

export const asNumber = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/,(?=\d{3}\b)/g, "")));
