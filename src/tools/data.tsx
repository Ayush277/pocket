"use client";

import { define } from "./define";
import { CsvCharts, CsvStudio } from "./csv";

const sortKeys = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sortKeys)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sortKeys(x)]))
      : v;

export default Object.fromEntries([
  define({
    slug: "json-formatter",
    files: { kinds: ["json", "text"], title: "Open a JSON file, or paste below" },
    input: { label: "JSON", sample: '{"name":"Ada","tags":["math","code"],"active":true}' },
    live: true,
    fields: [
      { key: "indent", label: "Output", type: "select", value: "2", options: [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"], ["0", "Minified"]] },
      { key: "sort", label: "Sort keys", type: "checkbox", value: false },
    ],
    note: "Numbers larger than 2^53 lose precision when reformatted.",
    run({ text, values }) {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Not valid JSON: ${(e as Error).message}`);
      }
      const indent = values.indent === "tab" ? "\t" : Number(values.indent);
      return { text: JSON.stringify(values.sort ? sortKeys(data) : data, null, indent), textName: "formatted.json" };
    },
  }),
  ["csv-studio", CsvStudio],
  ["csv-charts", CsvCharts],
]);
