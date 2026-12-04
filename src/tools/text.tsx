"use client";

import { Stats } from "@/components/tool/Stats";
import { textStats } from "@/lib/text";
import { define } from "./define";
import { Markdown } from "./markdown";

const textFiles = { kinds: ["text", "csv", "json"], title: "Open a text file, or type below" };

export default Object.fromEntries([
  define({
    slug: "word-counter",
    files: textFiles,
    input: { label: "Text", sample: "The quick brown fox jumps over the lazy dog. It did not look back." },
    live: true,
    run: ({ text }) => ({ node: <Stats data={textStats(text)} /> }),
  }),
  define({
    slug: "text-cleaner",
    files: textFiles,
    input: { label: "Text", sample: "  banana \napple\n\nbanana\n  cherry  " },
    live: true,
    fields: [
      { key: "trim", label: "Trim each line", type: "checkbox", value: true },
      { key: "spaces", label: "Collapse repeated spaces", type: "checkbox", value: false },
      { key: "empty", label: "Remove empty lines", type: "checkbox", value: true },
      { key: "unique", label: "Remove duplicate lines", type: "checkbox", value: false },
      { key: "order", label: "Order", type: "select", value: "keep", options: [["keep", "Keep"], ["az", "A–Z"], ["za", "Z–A"], ["reverse", "Reverse"]] },
      { key: "case", label: "Case", type: "select", value: "keep", options: [["keep", "Keep"], ["lower", "lowercase"], ["upper", "UPPERCASE"]] },
    ],
    run({ text, values }) {
      let lines = text.split(/\r?\n/);
      if (values.spaces) lines = lines.map((l) => l.replace(/[ \t]+/g, " "));
      if (values.trim) lines = lines.map((l) => l.trim());
      if (values.empty) lines = lines.filter((l) => l.trim());
      if (values.unique) lines = [...new Set(lines)];
      if (values.order === "az" || values.order === "za") lines.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }) * (values.order === "az" ? 1 : -1));
      if (values.order === "reverse") lines.reverse();
      const out = lines.join("\n");
      return { text: values.case === "lower" ? out.toLowerCase() : values.case === "upper" ? out.toUpperCase() : out, textName: "cleaned.txt" };
    },
  }),
  ["markdown-editor", Markdown],
]);
