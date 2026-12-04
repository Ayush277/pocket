"use client";

import { PDFDocument, rgb, StandardFonts, type PDFFont } from "@cantoo/pdf-lib";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { type Output } from "@/lib/files";
import { pdfBlob } from "@/lib/pdf";

type Line = { text: string; qty: string; price: string };
type Doc = { number: string; date: string; currency: string; from: string; to: string; notes: string; tax: string; discount: string; lines: Line[] };

function totals(d: Doc) {
  const subtotal = d.lines.reduce((n, l) => n + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const discount = (subtotal * (Number(d.discount) || 0)) / 100;
  const tax = ((subtotal - discount) * (Number(d.tax) || 0)) / 100;
  return { subtotal, discount, tax, total: subtotal - discount + tax };
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  return text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [""];
    for (const char of paragraph) {
      const next = lines[lines.length - 1] + char;
      if (font.widthOfTextAtSize(next, size) <= width) lines[lines.length - 1] = next;
      else {
        const space = next.lastIndexOf(" ");
        if (space > 0) { lines[lines.length - 1] = next.slice(0, space); lines.push(next.slice(space + 1)); }
        else lines.push(char);
      }
    }
    return lines;
  });
}

async function build(title: string, d: Doc) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const room = (h: number) => { if (y - h < 50) { page = doc.addPage([595.28, 841.89]); y = 790; } };
  const put = (text: string, x: number, size = 10, f = font, right = false) =>
    page.drawText(text, { x: right ? x - f.widthOfTextAtSize(text, size) : x, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
  const block = (text: string, f = font, size = 10) => {
    for (const line of wrap(text, f, size, 495)) { room(14); put(line, 50, size, f); y -= 14; }
  };
  const money = (n: number) => `${d.currency} ${n.toFixed(2)}`.trim();
  // The built-in PDF fonts cover Latin text only; refuse rather than print wrong characters.
  const supported = new Set(font.getCharacterSet());
  const entered = [d.number, d.currency, d.from, d.to, d.notes, ...d.lines.map((l) => l.text)].join("");
  const missing = [...new Set(entered)].filter((c) => c !== "\n" && !supported.has(c.codePointAt(0)!));
  if (missing.length) throw new Error(`PDF export cannot write these characters: ${missing.join(" ")}. Use Latin text, and write currency as a code such as INR.`);
  put(title.toUpperCase(), 50, 22, bold); y -= 28;
  block(`${title} no. ${d.number}\nDate: ${d.date}`);
  y -= 12; block("From", bold); block(d.from || "-");
  y -= 8; block(title === "Invoice" ? "Bill to" : "Received from", bold); block(d.to || "-");
  y -= 20; room(30);
  put("Description", 50, 10, bold); put("Qty", 380, 10, bold, true); put("Price", 460, 10, bold, true); put("Amount", 545, 10, bold, true);
  y -= 8; page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1 }); y -= 16;
  for (const l of d.lines) {
    const rows = wrap(l.text || "-", font, 10, 270);
    room(rows.length * 14);
    put(String(Number(l.qty) || 0), 380, 10, font, true); put((Number(l.price) || 0).toFixed(2), 460, 10, font, true); put(money((Number(l.qty) || 0) * (Number(l.price) || 0)), 545, 10, font, true);
    for (const r of rows) { put(r, 50); y -= 14; }
    y -= 4;
  }
  const t = totals(d);
  y -= 10;
  for (const [name, value, f] of [["Subtotal", t.subtotal, font], ["Discount", -t.discount, font], ["Tax", t.tax, font], ["Total", t.total, bold]] as const) {
    room(16); put(name, 380, 11, f); put(money(value), 545, 11, f, true); y -= 16;
  }
  if (title === "Receipt") { room(30); y -= 10; put("PAID", 50, 18, bold); y -= 20; }
  if (d.notes) { y -= 16; block("Notes", bold); block(d.notes); }
  return pdfBlob(doc);
}

function Billing({ title }: { title: "Invoice" | "Receipt" }) {
  const [d, setD] = useState<Doc>(() => ({ number: "001", date: "", currency: "USD", from: "", to: "", notes: "", tax: "0", discount: "0", lines: [{ text: "", qty: "1", price: "0" }] }));
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const set = (patch: Partial<Doc>) => { setD({ ...d, ...patch }); setResult(undefined); setError(""); };
  const line = (i: number, patch: Partial<Line>) => set({ lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const input = (key: Exclude<keyof Doc, "lines">, label: string, type = "text") => (
    <Field label={label}><input name={key} type={type} className="input" value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /></Field>
  );
  const area = (key: "from" | "to" | "notes", label: string) => (
    <Field label={label}><textarea name={key} className="input" rows={3} value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /></Field>
  );
  async function save() {
    try {
      const date = d.date || new Date().toISOString().slice(0, 10);
      setResult({ name: `${title.toLowerCase()}-${d.number.replace(/[^\w-]+/g, "-") || "1"}.pdf`, blob: await build(title, { ...d, date }) });
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">{input("number", `${title} number`)}{input("date", "Date (blank is today)", "date")}{input("currency", "Currency")}</div>
      <div className="grid gap-3 sm:grid-cols-2">{area("from", "From")}{area("to", title === "Invoice" ? "Bill to" : "Received from")}</div>
      {d.lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_4.5rem_6rem_auto] items-end gap-2">
          <Field label="Item"><input className="input" value={l.text} onChange={(e) => line(i, { text: e.target.value })} /></Field>
          <Field label="Qty"><input type="number" className="input" value={l.qty} onChange={(e) => line(i, { qty: e.target.value })} /></Field>
          <Field label="Price"><input type="number" className="input" value={l.price} onChange={(e) => line(i, { price: e.target.value })} /></Field>
          <button type="button" aria-label="Remove item" className="btn !p-3" disabled={d.lines.length === 1} onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })}><X className="size-4" /></button>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => set({ lines: [...d.lines, { text: "", qty: "1", price: "0" }] })}><Plus className="size-4" /> Add item</button>
      <div className="grid gap-3 sm:grid-cols-2">{input("discount", "Discount %", "number")}{input("tax", "Tax %", "number")}</div>
      {area("notes", "Notes")}
      <p className="card p-4 text-xl font-semibold">Total: {d.currency} {totals(d).total.toFixed(2)}</p>
      <button type="button" data-run className="btn btn-primary" onClick={save}>Create PDF</button>
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

export default {
  "invoice-generator": () => <Billing title="Invoice" />,
  "receipt-generator": () => <Billing title="Receipt" />,
};
