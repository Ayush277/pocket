"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatBytes, type Output } from "@/lib/files";
import { remember } from "@/lib/recent";
import { InkCheckbox } from "@/components/relic/ink-checkbox";
import { PerforationProgress } from "@/components/relic/perforation-progress";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { useT } from "@/lib/i18n";
import { DropZone } from "./DropZone";
import { errorText, Field, Outputs, TextOutput } from "./ui";

export type Option = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "checkbox" | "range" | "password" | "color" | "textarea";
  value: string | number | boolean;
  options?: [string, string][];
  min?: number;
  max?: number;
  step?: number;
};

export type Values = Record<string, string | number | boolean>;
export type Result = { files?: Output[]; text?: string; textName?: string; node?: React.ReactNode; note?: string };

export type Spec = {
  slug: string;
  files?: { kinds: string[]; multiple?: boolean; min?: number; title: string };
  /** A text box. With `files` as well, an opened file fills the box. */
  input?: { label: string; sample?: string };
  fields?: Option[];
  action?: string;
  /** Run as the user types instead of waiting for a button. */
  live?: boolean;
  note?: string;
  run: (ctx: { files: File[]; text: string; values: Values; progress: (message: string) => void }) => Promise<Result> | Result;
};

export function Controls({ fields, values, onChange }: { fields: Option[]; values: Values; onChange: (v: Values) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => {
        const set = (v: string | number | boolean) => onChange({ ...values, [f.key]: v });
        if (f.type === "checkbox")
          return (
            <div key={f.key} className="flex items-center self-end py-2">
              <InkCheckbox name={f.key} data-name={f.key} label={f.label} checked={Boolean(values[f.key])} onCheckedChange={set} />
            </div>
          );
        return (
          <Field key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : ""} label={f.type === "range" ? `${f.label}: ${values[f.key]}` : f.label}>
            {f.type === "select" ? (
              <select name={f.key} className="input" value={String(values[f.key])} onChange={(e) => set(e.target.value)}>
                {f.options!.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea name={f.key} rows={4} className="input font-mono text-sm" value={String(values[f.key])} onChange={(e) => set(e.target.value)} />
            ) : (
              <input
                name={f.key}
                type={f.type}
                className={f.type === "range" ? "w-full" : f.type === "color" ? "input h-11" : "input"}
                min={f.min}
                max={f.max}
                step={f.step}
                autoComplete={f.type === "password" ? "new-password" : "off"}
                value={String(values[f.key])}
                onChange={(e) => set(f.type === "number" || f.type === "range" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}

export const defaults = (fields: Option[] = []): Values => Object.fromEntries(fields.map((f) => [f.key, f.value]));

/** A loader, plus a progress bar when the status counts "n of m" or a percentage. */
export function Busy({ status }: { status: string }) {
  const count = /(\d+) of (\d+)/.exec(status);
  const percent = /(\d+)%/.exec(status);
  const value = count ? (Number(count[1]) / Number(count[2])) * 100 : percent ? Number(percent[1]) : undefined;
  return (
    <div data-busy className="pop flex items-center gap-3">
      <span className="uv-spinner" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted-foreground">{status}</p>
        {value !== undefined ? <PerforationProgress className="mt-2" value={value} label="Progress" /> : <div aria-hidden className="busy-bar mt-2" />}
      </div>
    </div>
  );
}

export function Runner({ spec }: { spec: Spec }) {
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [values, setValues] = useState(() => defaults(spec.fields));
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const t = useT();

  const reset = () => {
    run.current++;
    setResult(undefined);
    setError("");
    setStatus("");
    setBusy(false);
  };

  async function execute() {
    const id = ++run.current;
    setBusy(true);
    setError("");
    setStatus(t("working"));
    try {
      const out = await spec.run({ files, text, values, progress: (m) => id === run.current && setStatus(m) });
      if (id !== run.current) return;
      setResult(out);
      setStatus("Done");
    } catch (e) {
      if (id !== run.current) return;
      setResult(undefined);
      setError(errorText(e));
      setStatus("");
    }
    setBusy(false);
  }

  const ready = (!spec.files || spec.input || files.length >= (spec.files.min ?? 1)) && (!spec.input || text !== "");

  useEffect(() => {
    if (!spec.live) return;
    if (!ready) return reset();
    const timer = setTimeout(execute, 250);
    return () => clearTimeout(timer);
  }, [files, text, values, spec]);

  async function pick(picked: File[]) {
    reset();
    remember(picked, spec.slug);
    if (spec.input) {
      if (picked[0].size > 5 * 1024 * 1024) return setError("This text file is larger than 5 MB.");
      return setText(await picked[0].text());
    }
    setFiles((old) => (spec.files!.multiple ? [...old, ...picked] : picked));
  }

  const move = (i: number, by: number) => {
    reset();
    setFiles((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  };

  return (
    <div className="space-y-6" data-chosen={spec.files ? files.length : undefined}>
      {spec.files && (
        <DropZone
          kinds={spec.files.kinds}
          multiple={spec.files.multiple}
          title={spec.files.title}
          compact={files.length > 0 || Boolean(spec.input)}
          onPick={pick}
        />
      )}
      {files.length > 0 && (
        <ol className="space-y-2" aria-label="Chosen files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="card pop flex items-center gap-2 p-3" style={{ "--i": i } as React.CSSProperties}>
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-sm text-muted-foreground">{formatBytes(f.size)}</span>
              {spec.files?.multiple && (
                <>
                  <button type="button" aria-label={`Move ${f.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="btn !p-2"><ArrowUp className="size-4" /></button>
                  <button type="button" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1} onClick={() => move(i, 1)} className="btn !p-2"><ArrowDown className="size-4" /></button>
                </>
              )}
              <button type="button" aria-label={`Remove ${f.name}`} className="btn !p-2" onClick={() => { reset(); setFiles(files.filter((_, j) => j !== i)); }}><X className="size-4" /></button>
            </li>
          ))}
        </ol>
      )}
      {spec.input && (
        <>
          <Field label={spec.input.label}>
            <textarea name="input" className="input font-mono text-sm" rows={10} value={text} spellCheck={false} onChange={(e) => { setText(e.target.value); if (!spec.live) reset(); }} />
          </Field>
          {spec.input.sample && !text && (
            <button type="button" className="btn" onClick={() => setText(spec.input!.sample!)}>Try a sample</button>
          )}
        </>
      )}
      {spec.fields && <Controls fields={spec.fields} values={values} onChange={(v) => { setValues(v); if (!spec.live) reset(); }} />}
      {!spec.live && (
        <button type="button" data-run className={`${shimmerButtonVariants({ size: "lg" })} max-sm:!w-full`} disabled={!ready || busy} onClick={execute}>
          {busy ? t("working") : (spec.action ?? t("run"))}
        </button>
      )}
      {busy && !spec.live && <Busy status={status} />}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result?.files && <Outputs files={result.files} note={result.note} />}
      {result?.node && <div data-result>{result.node}</div>}
      {result?.text !== undefined && <TextOutput text={result.text} name={result.textName} />}
      {result?.note && !result.files && <p className="font-semibold">{result.note}</p>}
      {spec.note && <p className="text-sm text-muted-foreground">{spec.note}</p>}
      <p role="status" className="border-t border-border pt-3 text-xs uppercase text-muted-foreground">
        {status || (ready ? "Ready" : "Waiting for input")} · runs in this browser
      </p>
    </div>
  );
}
