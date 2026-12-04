"use client";

import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { onFiles } from "@/lib/bus";
import { T } from "@/lib/i18n";
import { acceptAttr, accepts } from "@/lib/files";

export function DropZone({
  kinds,
  multiple = false,
  title,
  hint,
  onPick,
  compact = false,
}: {
  kinds: readonly string[];
  multiple?: boolean;
  title: React.ReactNode;
  hint?: React.ReactNode;
  onPick: (files: File[]) => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const take = useRef<(files: File[]) => boolean>(() => false);

  take.current = (files) => {
    const ok = files.filter((f) => accepts(kinds, f));
    if (!ok.length) {
      setError(`That file type is not supported here (${kinds.join(", ")}).`);
      return false;
    }
    setError("");
    onPick(multiple ? ok : ok.slice(0, 1));
    return true;
  };

  useEffect(() => onFiles((files) => take.current(files)), []);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take.current([...e.dataTransfer.files]);
      }}
      className={`card border-dashed text-center transition-colors ${compact ? "p-4" : "p-10"} ${over ? "!border-ring bg-accent" : ""}`}
    >
      {!compact && <span className="mx-auto mb-4 grid size-12 place-items-center rounded-xl border bg-muted/50"><Upload className="size-5" aria-hidden /></span>}
      <p className={compact ? "font-medium" : "text-2xl font-semibold tracking-tight"}>{title}</p>
      {hint && <p className="mt-1 text-sm opacity-70">{hint}</p>}
      <button type="button" className="btn btn-primary mt-4" onClick={() => input.current?.click()}>
        <T k={multiple ? "chooseMany" : "choose"} />
      </button>
      <p className="eyebrow mt-3"><T k="dropNote" /></p>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={acceptAttr(kinds)}
        onChange={(e) => {
          take.current([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {error && <p role="alert" className="mt-3 font-semibold text-destructive">{error}</p>}
    </div>
  );
}
