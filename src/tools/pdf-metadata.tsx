"use client";

import { PDFName } from "@cantoo/pdf-lib";
import { useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { baseName, type Output } from "@/lib/files";
import { loadPdf, pdfBlob } from "@/lib/pdf";
import { remember } from "@/lib/recent";

const keys = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer"] as const;
type Meta = Record<(typeof keys)[number], string>;

export function Metadata() {
  const [file, setFile] = useState<File>();
  const [meta, setMeta] = useState<Meta>();
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");

  const guard = async (work: () => Promise<void>) => {
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const open = (picked: File) =>
    guard(async () => {
      setFile(picked);
      setMeta(undefined);
      setResult(undefined);
      remember([picked], "pdf-metadata");
      const doc = await loadPdf(picked);
      setMeta({
        Title: doc.getTitle() ?? "",
        Author: doc.getAuthor() ?? "",
        Subject: doc.getSubject() ?? "",
        Keywords: doc.getKeywords() ?? "",
        Creator: doc.getCreator() ?? "",
        Producer: doc.getProducer() ?? "",
      });
    });

  const save = (strip: boolean) =>
    guard(async () => {
      const doc = await loadPdf(file!);
      // Drop the XMP copy too, or old values would remain readable.
      doc.catalog.delete(PDFName.of("Metadata"));
      if (strip) {
        const info = doc.context.trailerInfo.Info;
        if (info) doc.context.delete(info as never);
        doc.context.trailerInfo.Info = undefined;
      } else {
        doc.setTitle(meta!.Title);
        doc.setAuthor(meta!.Author);
        doc.setSubject(meta!.Subject);
        doc.setKeywords(meta!.Keywords ? [meta!.Keywords] : []);
        doc.setCreator(meta!.Creator);
        doc.setProducer(meta!.Producer);
      }
      setResult({ name: `${baseName(file!.name)}-${strip ? "clean" : "metadata"}.pdf`, blob: await pdfBlob(doc) });
    });

  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Drop a PDF" compact={Boolean(file)} onPick={([f]) => open(f)} />
      {meta && (
        <>
          <p className="font-semibold">{file!.name}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {keys.map((k) => (
              <Field key={k} label={k}>
                <input name={k} className="input" value={meta[k]} onChange={(e) => { setMeta({ ...meta, [k]: e.target.value }); setResult(undefined); }} />
              </Field>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" data-run className="btn btn-primary" onClick={() => save(false)}>Save changes</button>
            <button type="button" className="btn" onClick={() => save(true)}>Remove all metadata</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}
