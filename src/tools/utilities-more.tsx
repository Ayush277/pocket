"use client";

import { useState } from "react";
import { InkCheckbox } from "@/components/relic/ink-checkbox";
import { Stats } from "@/components/tool/Stats";
import { ReportTable } from "@/components/tool/Table";
import { evaluate } from "@/lib/expression";
import { define } from "./define";

const keys = ["sin(", "cos(", "tan(", "ln(", "log(", "sqrt(", "(", ")", "^", "!", "7", "8", "9", "÷", "π", "4", "5", "6", "×", "e", "1", "2", "3", "−", "%", "0", ".", "mod", "+", "="];

function Scientific() {
  const [text, setText] = useState("");
  const [degrees, setDegrees] = useState(true);
  const [history, setHistory] = useState<string[]>([]);
  const [error, setError] = useState("");
  let live = "";
  try {
    if (text) live = String(evaluate(text, degrees));
  } catch {
    live = "";
  }
  function solve() {
    if (!text) return;
    try {
      const value = String(evaluate(text, degrees));
      setHistory((h) => [`${text} = ${value}`, ...h].slice(0, 10));
      setText(value);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="mx-auto max-w-md space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); solve(); }}>
        <input name="expression" aria-label="Expression" autoComplete="off" className="input !py-4 text-right font-mono text-2xl" value={text} onChange={(e) => { setText(e.target.value); setError(""); }} />
      </form>
      <p data-result role="status" className="h-6 text-right font-mono text-muted-foreground">{error ? <span className="text-destructive">{error}</span> : live}</p>
      <InkCheckbox label="Angles in degrees" checked={degrees} onCheckedChange={setDegrees} />
      <div className="grid grid-cols-5 gap-2">
        {keys.map((k) => <button key={k} type="button" className={`btn justify-center !px-1 font-mono ${k === "=" ? "btn-primary" : ""}`} onClick={() => (k === "=" ? solve() : setText(text + k))}>{k.length > 1 ? k.replace("(", "") : k}</button>)}
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn flex-1 justify-center" onClick={() => setText("")}>Clear</button>
        <button type="button" className="btn flex-1 justify-center" onClick={() => setText(text.slice(0, -1))}>Delete</button>
      </div>
      {history.length > 0 && <ul className="card divide-y p-2 font-mono text-sm">{history.map((h, i) => <li key={i} className="py-1">{h}</li>)}</ul>}
    </div>
  );
}

const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export default {
  "scientific-calculator": Scientific,
  ...Object.fromEntries([
    define({
      slug: "compound-interest",
      live: true,
      fields: [
        { key: "principal", label: "Starting amount", type: "number", value: 10000, min: 0 },
        { key: "monthly", label: "Added each month", type: "number", value: 500, min: 0 },
        { key: "rate", label: "Yearly rate %", type: "number", value: 7, step: 0.1 },
        { key: "years", label: "Years", type: "number", value: 10, min: 1, max: 80 },
        { key: "times", label: "Compounded", type: "select", value: "12", options: [["1", "Yearly"], ["4", "Quarterly"], ["12", "Monthly"], ["365", "Daily"]] },
      ],
      note: "An estimate that assumes a constant rate. It is not financial advice.",
      run({ values }) {
        const years = Math.min(80, Math.max(1, Math.floor(Number(values.years) || 1)));
        const n = Number(values.times);
        const monthly = (1 + (Number(values.rate) || 0) / 100 / n) ** (n / 12) - 1;
        let balance = Number(values.principal) || 0;
        let paid = balance;
        const rows = [];
        for (let y = 1; y <= years; y++) {
          for (let m = 0; m < 12; m++) {
            balance = balance * (1 + monthly) + (Number(values.monthly) || 0);
            paid += Number(values.monthly) || 0;
          }
          rows.push([y, money(paid), money(balance - paid), money(balance)]);
        }
        return { node: <div className="space-y-4"><Stats data={{ "Final balance": money(balance), "Paid in": money(paid), Growth: money(balance - paid) }} /><ReportTable head={["Year", "Paid in", "Growth", "Balance"]} rows={rows} /></div> };
      },
    }),
    define({
      slug: "aspect-ratio-calculator",
      live: true,
      fields: [
        { key: "width", label: "Width", type: "number", value: 1920, min: 1 },
        { key: "height", label: "Height", type: "number", value: 1080, min: 1 },
        { key: "newWidth", label: "New width (to find height)", type: "number", value: 1280, min: 0 },
        { key: "newHeight", label: "New height (to find width)", type: "number", value: 0, min: 0 },
      ],
      run({ values }) {
        const w = Number(values.width);
        const h = Number(values.height);
        if (!(w > 0 && h > 0)) throw new Error("Enter a width and a height above zero.");
        const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
        const scale = Number.isInteger(w) && Number.isInteger(h) ? gcd(w, h) : 1;
        const data: Record<string, string | number> = { Ratio: `${w / scale}:${h / scale}`, Decimal: (w / h).toFixed(4) };
        if (Number(values.newWidth) > 0) data[`Height at width ${values.newWidth}`] = Number(((Number(values.newWidth) * h) / w).toFixed(2));
        if (Number(values.newHeight) > 0) data[`Width at height ${values.newHeight}`] = Number(((Number(values.newHeight) * w) / h).toFixed(2));
        return { node: <Stats data={data} /> };
      },
    }),
    define({
      slug: "date-calculator",
      live: true,
      fields: [
        { key: "from", label: "From (YYYY-MM-DD)", type: "text", value: "2026-01-01" },
        { key: "to", label: "To (YYYY-MM-DD)", type: "text", value: "2026-12-31" },
        { key: "add", label: "Days to add to the first date", type: "number", value: 90 },
      ],
      run({ values }) {
        const [a, b] = [values.from, values.to].map((d) => Date.parse(`${d}T00:00:00Z`));
        if (Number.isNaN(a) || Number.isNaN(b)) throw new Error("Use dates like 2026-12-05.");
        const days = Math.round((b - a) / 86400000);
        let work = 0;
        for (let t = Math.min(a, b), n = 0; t < Math.max(a, b) && n < 40000; t += 86400000, n++) if (new Date(t).getUTCDay() % 6 !== 0) work++;
        const added = new Date(a + (Number(values.add) || 0) * 86400000);
        return { node: <Stats data={{ Days: days, Weeks: (days / 7).toFixed(1), "Weekdays": work, [`${values.add || 0} days later`]: Number.isNaN(added.getTime()) ? "Out of range" : added.toISOString().slice(0, 10) }} /> };
      },
    }),
  ]),
};
