"use client";

import { randomIndex } from "@/lib/random";
import { redactions } from "@/lib/text";
import { define } from "./define";

const sets: [string, string, string][] = [["lower", "Lowercase", "abcdefghijklmnopqrstuvwxyz"], ["upper", "Uppercase", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"], ["digits", "Numbers", "0123456789"], ["symbols", "Symbols", "!@#$%^&*()-_=+[]{};:,.?"]];

export default Object.fromEntries([
  define({
    slug: "password-generator",
    action: "Generate",
    fields: [
      { key: "length", label: "Length", type: "range", value: 20, min: 8, max: 64 },
      { key: "count", label: "How many", type: "number", value: 5, min: 1, max: 100 },
      ...sets.map(([key, label]) => ({ key, label, type: "checkbox" as const, value: true })),
      { key: "clear", label: "Skip look-alikes (Il1O0)", type: "checkbox", value: false },
    ],
    note: "Passwords are not saved anywhere. Store them in a password manager.",
    run({ values }) {
      const chosen = sets.filter(([k]) => values[k]).map(([, , chars]) => (values.clear ? chars.replace(/[Il1O0]/g, "") : chars));
      if (!chosen.length) throw new Error("Choose at least one character set.");
      const pool = chosen.join("");
      const length = Number(values.length);
      const make = () => {
        // Redraw until every chosen set appears, which keeps all valid passwords equally likely.
        for (;;) {
          const p = Array.from({ length }, () => pool[randomIndex(pool.length)]).join("");
          if (chosen.every((set) => [...p].some((c) => set.includes(c)))) return p;
        }
      };
      const count = Math.min(100, Math.max(1, Math.floor(Number(values.count) || 1)));
      return { text: Array.from({ length: count }, make).join("\n"), textName: "passwords.txt", note: `About ${Math.floor(length * Math.log2(pool.length))} bits of entropy each` };
    },
  }),
  define({
    slug: "text-redactor",
    files: { kinds: ["text", "csv", "json"], title: "Open a text file, or paste below" },
    input: { label: "Text", sample: "Write to ada@example.com or call +1 415 555 0134. Server 10.0.0.12." },
    live: true,
    fields: [
      ...redactions.map(([key, label]) => ({ key, label, type: "checkbox" as const, value: true })),
      { key: "words", label: "Also hide these words (comma separated)", type: "text", value: "" },
    ],
    note: "Pattern matching misses things, especially names and addresses. Read the result before sharing it.",
    run({ text, values }) {
      let out = text;
      let hits = 0;
      const hide = (re: RegExp, tag: string) => (out = out.replace(re, () => (hits++, `[${tag}]`)));
      // Order matters: links and emails first so their digits are not read as phone numbers.
      for (const key of ["url", "email", "ip", "card", "phone"]) if (values[key]) hide(redactions.find(([k]) => k === key)![2], key);
      for (const w of String(values.words).split(",").map((w) => w.trim()).filter(Boolean)) hide(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "hidden");
      return { text: out, textName: "redacted.txt", note: `${hits} items hidden` };
    },
  }),
]);
