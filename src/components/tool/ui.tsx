"use client";

import { Check, Copy, Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { download, formatBytes, textBlob, zip, type Output } from "@/lib/files";
import { useT } from "@/lib/i18n";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          alert("Copying was blocked by the browser. Select the text and copy it manually.");
        }
      }}
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? "Copied" : label}
    </button>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

export function TextOutput({ text, name = "result.txt", label = "Result" }: { text: string; name?: string; label?: string }) {
  return (
    <div data-result>
      <Field label={label}>
        <textarea readOnly value={text} rows={12} className="input font-mono text-sm" />
      </Field>
      <div className="mt-3 flex flex-wrap gap-3">
        <CopyButton text={text} />
        <button type="button" data-guide="download" className="btn" disabled={!text} onClick={() => download(textBlob(text), name)}>
          <Download className="size-4" /> Download
        </button>
      </div>
    </div>
  );
}

export function useObjectUrl(blob: Blob | undefined) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

function OutputRow({ file, index, main }: { file: Output; index: number; main: boolean }) {
  const url = useObjectUrl(file.blob);
  const type = file.blob.type;
  return (
    <li className="card pop flex flex-wrap items-center gap-3 p-3" style={{ "--i": index } as React.CSSProperties} data-output={file.name} data-size={file.blob.size}>
      {type.startsWith("image/") && url && <img src={url} alt="" className="size-14 rounded object-contain" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{file.name}</span>
        <span className="text-sm text-muted-foreground">{formatBytes(file.blob.size)}</span>
      </span>
      {type.startsWith("audio/") && url && <audio controls src={url} className="max-w-full" />}
      <button type="button" data-guide={main ? "download" : undefined} className="btn max-sm:w-full" onClick={() => download(file.blob, file.name)}>
        <Download className="size-4" /> Download
      </button>
    </li>
  );
}

/** A drawn tick and a small burst of colour when a result is ready. */
function Success() {
  const t = useT();
  return (
    <p role="status" className="burst pop flex items-center gap-2.5 font-semibold">
      {Array.from({ length: 10 }, (_, i) => <i key={i} aria-hidden style={{ "--i": i } as React.CSSProperties} />)}
      <svg viewBox="0 0 24 24" className="tick size-6 fill-none stroke-ok" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-6.5" /></svg>
      {t("ready")}
    </p>
  );
}

export function Outputs({ files, note }: { files: Output[]; note?: string }) {
  return (
    <div data-result className="space-y-3">
      <Success />
      {note && <p className="font-semibold">{note}</p>}
      {files.length > 1 && (
        <button type="button" data-guide="download" className="btn btn-primary max-sm:w-full" onClick={async () => download(await zip(files), "results.zip")}>
          <Download className="size-4" /> Download all as ZIP
        </button>
      )}
      <ul className="space-y-3">
        {files.slice(0, 100).map((f, i) => (
          <OutputRow key={i} file={f} index={i} main={files.length === 1} />
        ))}
      </ul>
      {files.length > 100 && <p className="text-sm text-muted-foreground">Showing 100 of {files.length}. The ZIP contains all of them.</p>}
    </div>
  );
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
