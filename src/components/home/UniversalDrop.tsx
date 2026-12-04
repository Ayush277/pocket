"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { BorderBeam } from "@/components/vengeance/border-beam";
import { hold } from "@/lib/bus";
import { T } from "@/lib/i18n";
import { formatBytes, kindOf } from "@/lib/files";
import { tools } from "@/registry/tools";

export function UniversalDrop() {
  const [files, setFiles] = useState<File[]>([]);
  const router = useRouter();
  const matches = files.length
    ? tools
        .filter((t) => files.every((f) => t.accepts.includes(kindOf(f)) || t.accepts.includes("any")))
        .sort((a, b) => Number(a.accepts.includes("any")) - Number(b.accepts.includes("any")))
    : [];
  return (
    <div className="mt-6 sm:mt-8">
      <div className="relative rounded-2xl">
        <DropZone kinds={["any"]} multiple title={<T k="drop" />} hint={<T k="dropHint" />} onPick={setFiles} />
        <BorderBeam />
      </div>
      {files.length > 0 && (
        <div className="card pop mt-4 p-4" aria-live="polite">
          <p className="font-bold">
            {files.length === 1 ? `${files[0].name} · ${kindOf(files[0])} · ${formatBytes(files[0].size)}` : `${files.length} files`}
          </p>
          {matches.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {matches.map((t) => (
                <button key={t.slug} type="button" className="btn pop" onClick={() => { hold(files); router.push(`/tools/${t.slug}/`); }}>
                  {t.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-muted-foreground">No single tool takes all of these together. Try fewer files.</p>
          )}
          <button type="button" className="mt-3 text-sm underline" onClick={() => setFiles([])}>Clear</button>
        </div>
      )}
    </div>
  );
}
