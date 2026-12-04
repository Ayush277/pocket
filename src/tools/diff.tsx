"use client";

import { diffLines } from "diff";
import { useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { Field } from "@/components/tool/ui";
import { remember } from "@/lib/recent";

export function Diff() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [space, setSpace] = useState(false);
  const [error, setError] = useState("");
  const parts = a || b ? diffLines(a, b, { ignoreWhitespace: space, timeout: 3000 }) : [];
  const count = (key: "added" | "removed") => (parts ?? []).filter((p) => p[key]).reduce((n, p) => n + p.count!, 0);

  async function open(files: File[]) {
    if (files.some((f) => f.size > 2 * 1024 * 1024)) return setError("Files up to 2 MB can be compared.");
    setError("");
    remember(files, "diff-checker");
    const [x, y] = await Promise.all(files.map((f) => f.text()));
    if (y !== undefined) { setA(x); setB(y); } else if (!a) setA(x); else setB(x);
  }

  return (
    <div className="space-y-4">
      <DropZone kinds={["text", "json", "csv"]} multiple compact title="Open one or two text files, or paste below" onPick={(f) => open(f.slice(0, 2))} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Original"><textarea name="a" className="input font-mono text-sm" rows={10} value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} /></Field>
        <Field label="Changed"><textarea name="b" className="input font-mono text-sm" rows={10} value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} /></Field>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={space} onChange={(e) => setSpace(e.target.checked)} /> Ignore leading and trailing spaces</label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {(a || b) && !parts && <p role="alert" className="text-destructive">These texts differ too much to compare quickly.</p>}
      {(a || b) && parts && (
        <div data-result>
          <p className="mb-2 font-semibold">{a === b ? "The texts are identical." : `${count("added")} lines added, ${count("removed")} removed`}</p>
          <pre className="card max-h-[60vh] overflow-auto p-3 text-sm">
            {parts.map((p, i) => (
              <span key={i} className={`block whitespace-pre-wrap ${p.added ? "bg-green-500/25" : p.removed ? "bg-red-500/25" : ""}`}>
                {p.value.replace(/\n$/, "").split("\n").map((l) => `${p.added ? "+" : p.removed ? "-" : " "} ${l}`).join("\n")}
              </span>
            ))}
          </pre>
        </div>
      )}
    </div>
  );
}
