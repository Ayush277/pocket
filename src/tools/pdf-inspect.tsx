"use client";

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream, PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, type PDFObject } from "@cantoo/pdf-lib";
import { diffWords } from "diff";
import { useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { ReportTable } from "@/components/tool/Table";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { InkCheckbox } from "@/components/relic/ink-checkbox";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { encode, makeCanvas } from "@/lib/canvas";
import { baseName, bytesBlob, formatBytes, type Output, plural } from "@/lib/files";
import { loadPdf, openForReading, pdfBlob, renderPage } from "@/lib/pdf";
import { pageLines } from "@/lib/pdf-text";
import { viewSize } from "@/lib/pdf-layout";
import { remember } from "@/lib/recent";
import { define } from "./define";
import { rasterize } from "./pdf-raster";

const pdfFiles = (title = "Drop a PDF") => ({ kinds: ["pdf"], title });
const name = (o: PDFObject | undefined) => (o ? o.toString().replace(/^\//, "") : "");
const key = (k: string) => PDFName.of(k);

const dictOf = (o: PDFObject) => (o instanceof PDFDict ? o : o instanceof PDFStream ? o.dict : undefined);
const objects = (doc: PDFDocument) => doc.context.enumerateIndirectObjects().map(([, o]) => o);

async function pageText(file: File) {
  const { doc, close } = await openForReading(file);
  try {
    const pages = [];
    for (let i = 0; i < doc.numPages; i++) pages.push((await pageLines(doc, i)).map((l) => l.text).join("\n"));
    return pages;
  } finally {
    await close();
  }
}

const paperName = (w: number, h: number) => {
  const known: [string, number, number][] = [["A3", 842, 1191], ["A4", 595, 842], ["A5", 420, 595], ["Letter", 612, 792], ["Legal", 612, 1008]];
  const [a, b] = [Math.min(w, h), Math.max(w, h)];
  return known.find(([, x, y]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3)?.[0] ?? "Custom";
};

const tools = [
  define({
    slug: "compare-pdf",
    files: { kinds: ["pdf"], multiple: true, min: 2, title: "Drop the original, then the new version" },
    action: "Compare",
    async run({ files: [a, b], progress }) {
      progress("Reading text");
      const [left, right] = [await pageText(a), await pageText(b)];
      const first = await openForReading(a);
      const second = await openForReading(b);
      try {
        const count = Math.max(left.length, right.length);
        const pages = [];
        for (let i = 0; i < count; i++) {
          progress(`Page ${i + 1} of ${count}`);
          const parts = diffWords(left[i] ?? "", right[i] ?? "");
          let picture: string | undefined;
          let changed = 100;
          if (i < left.length && i < right.length && i < 30) {
            const one = (await renderPage(first.doc, i, 0.7)).canvas;
            const two = (await renderPage(second.doc, i, 0.7)).canvas;
            const w = Math.max(one.width, two.width);
            const h = Math.max(one.height, two.height);
            const pixels = [one, two].map((c) => {
              const { ctx } = makeCanvas(w, h);
              ctx.fillStyle = "#fff";
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(c, 0, 0);
              return ctx.getImageData(0, 0, w, h);
            });
            const [p, q] = pixels;
            let count = 0;
            for (let n = 0; n < p.data.length; n += 4) {
              const differs = Math.abs(p.data[n] - q.data[n]) + Math.abs(p.data[n + 1] - q.data[n + 1]) + Math.abs(p.data[n + 2] - q.data[n + 2]) > 40;
              if (differs) {
                count++;
                q.data.set([230, 50, 60, 255], n);
              }
            }
            changed = (count / (w * h)) * 100;
            if (count) {
              const { canvas, ctx } = makeCanvas(w, h);
              ctx.putImageData(q, 0, 0);
              picture = canvas.toDataURL();
            }
          }
          const textChanged = parts.some((p) => p.added || p.removed);
          pages.push({ n: i + 1, parts, picture, changed, same: !textChanged && changed === 0 });
        }
        const different = pages.filter((p) => !p.same);
        return {
          node: (
            <div className="space-y-4">
              <p className="font-medium">{different.length ? `${different.length} of ${count} pages differ` : "No differences found in text or appearance"}</p>
              {different.map((p) => (
                <article key={p.n} className="card space-y-3 p-4">
                  <h3 className="font-medium">Page {p.n}{p.n > left.length ? " (only in the new file)" : p.n > right.length ? " (only in the original)" : ` · ${p.changed.toFixed(1)}% of pixels changed`}</h3>
                  <p className="max-h-48 overflow-auto whitespace-pre-wrap text-sm">
                    {p.parts.map((part, i) => <span key={i} className={part.added ? "bg-ok/30" : part.removed ? "bg-destructive/30 line-through" : ""}>{part.value}</span>)}
                  </p>
                  {p.picture && <img src={p.picture} alt={`Changed areas on page ${p.n}, marked in red`} className="mx-auto max-h-96 border" />}
                </article>
              ))}
            </div>
          ),
        };
      } finally {
        await first.close();
        await second.close();
      }
    },
  }),
  define({
    slug: "repair-pdf",
    files: pdfFiles("Drop a damaged PDF"),
    action: "Repair",
    note: "Repair rebuilds the file structure. If that is not possible, readable pages are saved as pictures. Missing data cannot be recovered.",
    async run({ files: [file], progress }) {
      progress("Rebuilding structure");
      try {
        const source = await PDFDocument.load(await file.arrayBuffer(), { throwOnInvalidObject: false });
        const doc = await PDFDocument.create();
        (await doc.copyPages(source, source.getPageIndices())).forEach((p) => doc.addPage(p));
        if (!doc.getPageCount()) throw new Error("no pages");
        return { files: [{ name: `${baseName(file.name)}-repaired.pdf`, blob: await pdfBlob(doc) }], note: `Rebuilt ${plural(doc.getPageCount(), "page")}` };
      } catch {
        const doc = await rasterize(file, 150, 0.9, progress).catch(() => {
          throw new Error("This file is too damaged to recover any page.");
        });
        return { files: [{ name: `${baseName(file.name)}-recovered.pdf`, blob: await pdfBlob(doc) }], note: `Recovered ${plural(doc.getPageCount(), "page")} as pictures` };
      }
    },
  }),
  define({
    slug: "pdf-size-analyzer",
    files: pdfFiles(),
    action: "Analyse",
    async run({ files: [file] }) {
      const doc = await loadPdf(file);
      const totals = new Map<string, [number, number]>();
      for (const object of objects(doc)) {
        if (!(object instanceof PDFRawStream)) continue;
        const dict = object.dict;
        const type = name(dict.get(key("Type")));
        const sub = name(dict.get(key("Subtype")));
        const kind = sub === "Image" ? "Pictures" : sub === "Form" ? "Reusable drawings" : dict.has(key("Length1")) || /Type1C|CIDFontType0C|OpenType/.test(sub) ? "Fonts" : type === "Metadata" ? "Metadata" : type === "EmbeddedFile" ? "Attachments" : "Page drawing and other data";
        const [count, size] = totals.get(kind) ?? [0, 0];
        totals.set(kind, [count + 1, size + object.contents.length]);
      }
      const used = [...totals.values()].reduce((s, [, n]) => s + n, 0);
      const rows = [...totals].sort((a, b) => b[1][1] - a[1][1]).map(([k, [c, n]]) => [k, c, formatBytes(n), `${((n / file.size) * 100).toFixed(1)}%`]);
      rows.push(["File structure and uncounted data", "", formatBytes(Math.max(0, file.size - used)), `${(Math.max(0, 1 - used / file.size) * 100).toFixed(1)}%`]);
      return { node: <ReportTable head={["Content", "Items", "Size", "Share"]} rows={rows} note={`${file.name}: ${formatBytes(file.size)}`} /> };
    },
  }),
  define({
    slug: "pdf-structure",
    files: pdfFiles(),
    action: "Inspect",
    async run({ files: [file] }) {
      const doc = await loadPdf(file);
      const counts = new Map<string, number>();
      for (const o of objects(doc)) {
        const dict = dictOf(o);
        const label = dict ? name(dict.get(key("Type"))) || name(dict.get(key("Subtype"))) || (o instanceof PDFStream ? "Stream" : "Dictionary") : o.constructor.name.replace(/^PDF/, "");
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
      const rows: (string | number)[][] = [
        ["Pages", doc.getPageCount()],
        ["Indirect objects", objects(doc).length],
        ["Catalog entries", doc.catalog.keys().map(name).join(", ")],
        ...[...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => [`${k} objects`, n]),
      ];
      return { node: <ReportTable head={["Part", "Value"]} rows={rows} /> };
    },
  }),
  define({
    slug: "pdf-fonts",
    files: pdfFiles(),
    action: "List fonts",
    async run({ files: [file] }) {
      const doc = await loadPdf(file);
      const found = new Map<string, string[]>();
      for (const o of objects(doc)) {
        if (!(o instanceof PDFDict) || name(o.get(key("Type"))) !== "Font") continue;
        const sub = name(o.get(key("Subtype")));
        if (sub.startsWith("CIDFontType")) continue;
        let holder = o;
        if (sub === "Type0") holder = o.lookupMaybe(key("DescendantFonts"), PDFArray)?.lookupMaybe(0, PDFDict) ?? o;
        const descriptor = holder.lookupMaybe(key("FontDescriptor"), PDFDict);
        const embedded = sub === "Type3" || ["FontFile", "FontFile2", "FontFile3"].some((k) => descriptor?.has(key(k)));
        const base = name(o.get(key("BaseFont"))) || "(unnamed)";
        found.set(base, [base.replace(/^[A-Z]{6}\+/, ""), sub, embedded ? (/^[A-Z]{6}\+/.test(base) ? "Subset" : "Fully") : "No"]);
      }
      if (!found.size) return { note: "No fonts found. The pages may be pictures." };
      return { node: <ReportTable head={["Font", "Type", "Embedded"]} rows={[...found.values()]} /> };
    },
  }),
  define({
    slug: "pdf-attachments",
    files: pdfFiles(),
    action: "Find attachments",
    async run({ files: [file] }) {
      const { doc, close } = await openForReading(file);
      try {
        const files: Output[] = [];
        for (const [id, item] of (await doc.getAttachments()) ?? []) {
          // pdf.js lists attachments first and only reads their bytes when asked.
          const content = item.content ?? (await doc.getAttachmentContent(id));
          if (content) files.push({ name: String(item.filename || "attachment").replace(/[/\\]/g, "_"), blob: bytesBlob(content as Uint8Array<ArrayBuffer>, "application/octet-stream") });
        }
        return files.length ? { files, note: `${plural(files.length, "attachment")}. Open unfamiliar files with care.` } : { note: "This PDF has no attached files." };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "add-pdf-attachment",
    files: { kinds: ["any"], multiple: true, min: 2, title: "Drop the PDF first, then files to attach" },
    action: "Attach",
    async run({ files: [target, ...rest] }) {
      const doc = await loadPdf(target);
      for (const f of rest) await doc.attach(await f.arrayBuffer(), f.name, { mimeType: f.type || "application/octet-stream" });
      return { files: [{ name: `${baseName(target.name)}-attached.pdf`, blob: await pdfBlob(doc) }], note: `${rest.length} files attached` };
    },
  }),
  define({
    slug: "pdf-color-spaces",
    files: pdfFiles(),
    action: "Inspect",
    note: "Colours set directly in page drawing commands are not listed.",
    async run({ files: [file] }) {
      const doc = await loadPdf(file);
      const counts = new Map<string, number>();
      const add = (value: PDFObject | undefined) => {
        const v = value && doc.context.lookup(value);
        if (!v) return;
        const label = v instanceof PDFArray ? name(v.get(0)) : name(v);
        if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
      };
      for (const o of objects(doc)) {
        const dict = dictOf(o);
        if (!dict) continue;
        if (name(dict.get(key("Subtype"))) === "Image") add(dict.get(key("ColorSpace")));
        // /ColorSpace is a table of spaces in page resources, but a single name or array on images and shadings.
        const spaces = dict.lookup(key("ColorSpace"));
        if (spaces instanceof PDFDict) spaces.keys().forEach((k) => add(spaces.get(k)));
        const group = name(dict.get(key("S"))) === "Transparency" ? dict.get(key("CS")) : undefined;
        add(group);
      }
      return counts.size ? { node: <ReportTable head={["Colour space", "Uses"]} rows={[...counts]} /> } : { note: "No named colour spaces found." };
    },
  }),
  define({
    slug: "pdf-page-counter",
    files: { kinds: ["pdf"], multiple: true, title: "Drop one or more PDFs" },
    action: "Count",
    async run({ files, progress }) {
      const rows: (string | number)[][] = [];
      let total = 0;
      for (const [i, f] of files.entries()) {
        progress(`File ${i + 1} of ${files.length}`);
        const { doc, close } = await openForReading(f);
        rows.push([f.name, doc.numPages, formatBytes(f.size)]);
        total += doc.numPages;
        await close();
      }
      return { node: <ReportTable head={["File", "Pages", "Size"]} rows={rows} note={`${plural(total, "page")} in total`} /> };
    },
  }),
  define({
    slug: "pdf-page-size",
    files: pdfFiles(),
    action: "Measure",
    async run({ files: [file] }) {
      const doc = await loadPdf(file);
      const rows = doc.getPages().map((p, i) => {
        const { width: w, height: h } = viewSize(p);
        return [i + 1, paperName(w, h), `${w.toFixed(0)} × ${h.toFixed(0)}`, `${((w * 25.4) / 72).toFixed(0)} × ${((h * 25.4) / 72).toFixed(0)}`, `${(w / 72).toFixed(2)} × ${(h / 72).toFixed(2)}`, w > h ? "Landscape" : "Portrait"];
      });
      return { node: <ReportTable head={["Page", "Paper", "Points", "Millimetres", "Inches", "Orientation"]} rows={rows} /> };
    },
  }),
  define({
    slug: "pdf-version",
    files: pdfFiles(),
    action: "Check",
    async run({ files: [file] }) {
      const head = await file.slice(0, 2048).text();
      const header = /%PDF-(\d\.\d)/.exec(head)?.[1];
      if (!header) throw new Error("This file has no PDF header.");
      let catalog = "";
      let encrypted = false;
      try {
        catalog = name((await loadPdf(file)).catalog.get(key("Version")));
      } catch (e) {
        encrypted = /protected/.test(errorText(e));
        if (!encrypted) throw e;
      }
      return { node: <ReportTable head={["Property", "Value"]} rows={[["Header version", header], ["Catalog override", catalog || "None"], ["Effective version", catalog > header ? catalog : header], ["Password protected", encrypted ? "Yes" : "No"], ["Optimised for web", /\/Linearized/.test(head) ? "Yes" : "No"]]} /> };
    },
  }),
  define({
    slug: "pdf-word-counter",
    files: pdfFiles(),
    action: "Count words",
    async run({ files: [file] }) {
      const pages = await pageText(file);
      const count = (t: string) => (t.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
      const total = pages.reduce((s, p) => s + count(p), 0);
      if (!total) throw new Error("No text found. The pages are probably scans.");
      return { node: <ReportTable head={["Page", "Words", "Characters"]} rows={pages.map((p, i) => [i + 1, count(p), p.length])} note={`${plural(total, "word")} · about ${plural(Math.max(1, Math.round(total / 230)), "minute")} to read`} /> };
    },
  }),
];

type FormField = { name: string; kind: "text" | "check" | "choice"; value: string | boolean; options?: string[]; locked: boolean };

function FillForm() {
  const [file, setFile] = useState<File>();
  const [fields, setFields] = useState<FormField[]>([]);
  const [flatten, setFlatten] = useState(false);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");

  async function open(picked: File) {
    setError("");
    setResult(undefined);
    setFields([]);
    try {
      const list = (await loadPdf(picked)).getForm().getFields().flatMap((f): FormField[] => {
        const base = { name: f.getName(), locked: f.isReadOnly() };
        if (f instanceof PDFTextField) return [{ ...base, kind: "text", value: f.getText() ?? "" }];
        if (f instanceof PDFCheckBox) return [{ ...base, kind: "check", value: f.isChecked() }];
        if (f instanceof PDFDropdown || f instanceof PDFOptionList) return [{ ...base, kind: "choice", value: f.getSelected()[0] ?? "", options: f.getOptions() }];
        if (f instanceof PDFRadioGroup) return [{ ...base, kind: "choice", value: f.getSelected() ?? "", options: f.getOptions() }];
        return [];
      });
      if (!list.length) throw new Error("This PDF has no form fields. Use PDF Editor to type on it instead.");
      setFields(list);
      setFile(picked);
      remember([picked], "fill-pdf-form");
    } catch (e) {
      setError(errorText(e));
    }
  }

  const set = (i: number, value: string | boolean) => {
    setResult(undefined);
    setFields((list) => list.map((f, j) => (j === i ? { ...f, value } : f)));
  };

  async function save() {
    setError("");
    try {
      const doc = await loadPdf(file!);
      const form = doc.getForm();
      for (const f of fields.filter((f) => !f.locked)) {
        const target = form.getField(f.name);
        if (target instanceof PDFTextField) target.setText(String(f.value) || undefined);
        else if (target instanceof PDFCheckBox) f.value ? target.check() : target.uncheck();
        else if (target instanceof PDFDropdown || target instanceof PDFOptionList || target instanceof PDFRadioGroup) f.value ? target.select(String(f.value)) : target.clear();
      }
      if (flatten) form.flatten();
      setResult({ name: `${baseName(file!.name)}-filled.pdf`, blob: await pdfBlob(doc) });
    } catch (e) {
      setError(/encode/i.test(errorText(e)) ? "The form font cannot show some of those characters." : errorText(e));
    }
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["pdf"]} title="Drop a PDF form" compact={fields.length > 0} onPick={([f]) => open(f)} />
      {fields.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f, i) =>
              f.kind === "check" ? (
                <div key={f.name} className="flex items-center"><InkCheckbox label={f.name} disabled={f.locked} checked={Boolean(f.value)} onCheckedChange={(v) => set(i, v)} /></div>
              ) : (
                <Field key={f.name} label={f.name}>
                  {f.kind === "choice" ? (
                    <select name={f.name} className="input" disabled={f.locked} value={String(f.value)} onChange={(e) => set(i, e.target.value)}>
                      <option value="">None</option>
                      {f.options!.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input name={f.name} className="input" disabled={f.locked} value={String(f.value)} onChange={(e) => set(i, e.target.value)} />
                  )}
                </Field>
              ),
            )}
          </div>
          <InkCheckbox label="Lock the answers (flatten)" checked={flatten} onCheckedChange={setFlatten} />
          <button type="button" data-run className={shimmerButtonVariants({ size: "lg" })} onClick={save}>Save filled PDF</button>
        </>
      )}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

export default { ...Object.fromEntries(tools), "fill-pdf-form": FillForm };
