"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { Busy, Controls, defaults, type Spec, type Values } from "@/components/tool/Runner";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { accepts, type Output, plural } from "@/lib/files";
import { remember } from "@/lib/recent";
import { getTool } from "@/registry/tools";
import type { SpecTool } from "./define";

/** Tools that take files and give files back, so one can feed the next. */
const chainable = [
  "image-resizer", "image-converter", "image-compressor", "image-optimizer", "remove-metadata", "batch-image-processor", "social-image-resizer", "background-remover", "images-to-pdf",
  "merge-pdf", "rotate-pdf", "add-watermark", "page-numbers", "header-and-footer", "add-date", "compress-pdf", "grayscale-pdf", "n-up", "resize-pages", "add-margins", "reverse-pages", "delete-pages", "extract-pages", "split-pdf", "pdf-to-images", "flatten-pdf", "protect-pdf",
];

async function loadSpecs() {
  const { loaders } = await import(".");
  const modules = await Promise.all([loaders.pdf(), loaders.images(), loaders.social()]);
  const all: Record<string, SpecTool> = Object.assign({}, ...modules.map((m) => m.default));
  return new Map(chainable.flatMap((slug): [string, Spec][] => (all[slug]?.spec ? [[slug, all[slug].spec!]] : [])));
}

type Step = { key: number; slug: string; values: Values };
const storageKey = "pocket:workflow";

function Workflow() {
  const [specs, setSpecs] = useState<Map<string, Spec>>();
  const [steps, setSteps] = useState<Step[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Output[]>();

  useEffect(() => {
    loadSpecs().then((loaded) => {
      setSpecs(loaded);
      try {
        const saved: Step[] = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        setSteps(saved.filter((s) => loaded.has(s.slug)).map((s) => ({ ...s, values: { ...defaults(loaded.get(s.slug)!.fields), ...s.values } })));
      } catch {}
    }).catch((e) => setError(errorText(e)));
  }, []);

  const save = (list: Step[]) => {
    setSteps(list);
    setResult(undefined);
    // Passwords are never written to storage.
    try {
      localStorage.setItem(storageKey, JSON.stringify(list.map((s) => ({ ...s, values: Object.fromEntries(Object.entries(s.values).filter(([k]) => !specs!.get(s.slug)?.fields?.some((f) => f.key === k && f.type === "password"))) }))));
    } catch {}
  };

  async function run() {
    setError("");
    setResult(undefined);
    let current = files;
    try {
      for (const [n, step] of steps.entries()) {
        const spec = specs!.get(step.slug)!;
        const label = `Step ${n + 1}, ${getTool(step.slug)!.name}`;
        setStatus(label);
        const usable = current.filter((f) => accepts(spec.files!.kinds, f));
        if (!usable.length) throw new Error(`${label}: nothing from the previous step fits this tool (it needs ${spec.files!.kinds.join(", ")}).`);
        if (usable.length < (spec.files!.min ?? 1)) throw new Error(`${label}: needs at least ${spec.files!.min} files.`);
        const batches = spec.files!.multiple ? [usable] : usable.map((f) => [f]);
        const next: File[] = [];
        for (const [i, batch] of batches.entries()) {
          const out = await spec.run({ files: batch, text: "", values: step.values, progress: (m) => setStatus(`${label}${batches.length > 1 ? ` (file ${i + 1} of ${batches.length})` : ""}: ${m}`) });
          if (!out.files?.length) throw new Error(`${label} produced no files.`);
          next.push(...out.files.map((o) => new File([o.blob], o.name, { type: o.blob.type })));
        }
        current = next;
      }
      setResult(current.map((f) => ({ name: f.name, blob: f })));
    } catch (e) {
      setError(errorText(e));
    }
    setStatus("");
  }

  if (!specs) return error ? <p role="alert" className="card p-4 text-destructive">{error}</p> : <Busy status="Loading the steps" />;
  const move = (i: number, by: number) => {
    const list = [...steps];
    [list[i], list[i + by]] = [list[i + by], list[i]];
    save(list);
  };

  return (
    <div className="space-y-5">
      <DropZone kinds={["pdf", "image"]} multiple title="Add images or PDFs" compact={files.length > 0} onPick={(list) => { setFiles((old) => [...old, ...list]); setResult(undefined); remember(list, "workflow-builder"); }} />
      {files.length > 0 && <p className="card flex justify-between gap-3 p-3 text-sm"><span className="truncate">{files.map((f) => f.name).join(", ")}</span><button type="button" className="underline" onClick={() => { setFiles([]); setResult(undefined); }}>Clear</button></p>}
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.key} className="card space-y-3 p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-full bg-primary text-xs text-primary-foreground">{i + 1}</span>
              <span className="flex-1 font-medium">{getTool(s.slug)!.name}</span>
              <button type="button" className="btn !p-1.5" aria-label="Move step up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></button>
              <button type="button" className="btn !p-1.5" aria-label="Move step down" disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></button>
              <button type="button" className="btn !p-1.5" aria-label="Remove step" onClick={() => save(steps.filter((x) => x.key !== s.key))}><X className="size-3.5" /></button>
            </div>
            {specs.get(s.slug)!.fields && <Controls fields={specs.get(s.slug)!.fields!} values={s.values} onChange={(values) => save(steps.map((x) => (x.key === s.key ? { ...x, values } : x)))} />}
          </li>
        ))}
      </ol>
      <Field label="Add a step">
        <select name="add" className="input" value="" onChange={(e) => e.target.value && save([...steps, { key: Date.now(), slug: e.target.value, values: defaults(specs.get(e.target.value)!.fields) }])}>
          <option value="">Choose a tool…</option>
          {[...specs.keys()].map((slug) => <option key={slug} value={slug}>{getTool(slug)!.name}</option>)}
        </select>
      </Field>
      <button type="button" data-run className={shimmerButtonVariants({ size: "lg" })} disabled={!files.length || !steps.length || Boolean(status)} onClick={run}>Run workflow</button>
      {status && <Busy status={status} />}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={result} note={`${plural(result.length, "file")} ready`} />}
      <p className="text-sm text-muted-foreground">Your steps are remembered in this browser. Files are not.</p>
    </div>
  );
}

export default { "workflow-builder": Workflow };
