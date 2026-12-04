"use client";

import { define } from "./define";
import { render } from "./markdown";

const source = { files: { kinds: ["text", "csv", "json", "any"], title: "Open a text file, or paste below" }, live: true };
const list = (items: string[], values: Record<string, string | number | boolean>, name: string) => {
  if (!items.length) return { note: "Nothing found." };
  let out = values.unique ? [...new Set(items)] : items;
  if (values.sort) out = [...out].sort((a, b) => a.localeCompare(b));
  return { text: out.join(values.join === "comma" ? ", " : "\n"), textName: name, note: `${out.length} found` };
};
const fields = [
  { key: "unique", label: "Remove repeats", type: "checkbox" as const, value: true },
  { key: "sort", label: "Sort", type: "checkbox" as const, value: false },
  { key: "join", label: "Separate with", type: "select" as const, value: "line", options: [["line", "New lines"], ["comma", "Commas"]] as [string, string][] },
];

export default Object.fromEntries([
  define({
    ...source,
    slug: "extract-links",
    input: { label: "Text or HTML", sample: 'See https://example.com/a, <a href="https://example.org/b?x=1">this</a> and www.example.net.' },
    fields,
    run: ({ text, values }) => list((text.match(/\b(?:https?:\/\/|www\.)[^\s<>"'`)\]}]+/gi) ?? []).map((u) => u.replace(/[.,;:!?]+$/, "")), values, "links.txt"),
  }),
  define({
    ...source,
    slug: "extract-emails",
    input: { label: "Text", sample: "Ada <ada@example.com>, lin@example.org; and again ada@example.com." },
    fields,
    run: ({ text, values }) => list(text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [], values, "emails.txt"),
  }),
  define({
    ...source,
    slug: "markdown-preview",
    input: { label: "Markdown", sample: "## Release notes\n\n- Faster\n- Private\n\n> Quoted text\n\n`code`" },
    note: "Scripts, styles and remote pictures are removed.",
    run: ({ text }) => ({ node: <div className="card prose-lite overflow-auto p-5" dangerouslySetInnerHTML={{ __html: render(text) }} /> }),
  }),
]);
