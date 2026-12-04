"use client";

import { plural } from "@/lib/files";
import { useEffect, useState } from "react";
import { Field } from "@/components/tool/ui";

type Match = { index: number; text: string; groups: (string | undefined)[] };
type Reply = { matches: Match[]; replaced: string } | { error: string };

// Runs in a worker so a runaway pattern can be stopped without freezing the page.
const source = `onmessage = ({data: {pattern, flags, text, replacement}}) => {
  try {
    const re = new RegExp(pattern, flags);
    const all = new RegExp(pattern, flags.includes("g") ? flags : flags + "g");
    const matches = [];
    for (const m of text.matchAll(all)) {
      matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
      if (matches.length >= 500 || !flags.includes("g")) break;
    }
    postMessage({ matches, replaced: text.replace(re, replacement) });
  } catch (e) { postMessage({ error: e.message }); }
};`;

export function Regex() {
  const [pattern, setPattern] = useState("(\\d{4})-(\\d{2})");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("Due 2025-03 or 2025-04");
  const [replacement, setReplacement] = useState("$2/$1");
  const [reply, setReply] = useState<Reply>();

  useEffect(() => {
    if (!pattern) return setReply(undefined);
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    let worker: Worker | undefined;
    let limit: ReturnType<typeof setTimeout>;
    const wait = setTimeout(() => {
      worker = new Worker(url);
      limit = setTimeout(() => {
        worker?.terminate();
        setReply({ error: "Stopped: this pattern took longer than 2 seconds." });
      }, 2000);
      worker.onmessage = (e) => { clearTimeout(limit); setReply(e.data); };
      worker.postMessage({ pattern, flags, text, replacement });
    }, 200);
    return () => { clearTimeout(wait); clearTimeout(limit); worker?.terminate(); URL.revokeObjectURL(url); };
  }, [pattern, flags, text, replacement]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field label="Pattern"><input className="input font-mono" value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} /></Field>
        <Field label="Flags"><input className="input font-mono" value={flags} onChange={(e) => setFlags(e.target.value)} /></Field>
      </div>
      <Field label="Test text"><textarea className="input font-mono text-sm" rows={6} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <Field label="Replacement"><input className="input font-mono" value={replacement} onChange={(e) => setReplacement(e.target.value)} /></Field>
      {reply && "error" in reply && <p role="alert" className="card p-4 text-destructive">{reply.error}</p>}
      {reply && "matches" in reply && (
        <div data-result className="space-y-3">
          <p className="font-semibold">{plural(reply.matches.length, "match", "matches")}{reply.matches.length === 500 ? " (first 500)" : ""}</p>
          <ul className="space-y-2">{reply.matches.map((m, i) => <li key={i} className="card p-2 font-mono text-sm">{m.index}: <b>{m.text || "(empty)"}</b>{m.groups.length > 0 && ` · groups: ${m.groups.map((g) => g ?? "–").join(" | ")}`}</li>)}</ul>
          <Field label="After replacing"><textarea readOnly className="input font-mono text-sm" rows={4} value={reply.replaced} /></Field>
        </div>
      )}
    </div>
  );
}
