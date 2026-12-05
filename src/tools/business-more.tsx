"use client";

import { Stats } from "@/components/tool/Stats";
import { textBlob, type Output } from "@/lib/files";
import { flowToPdf, type Block } from "@/lib/flow";
import { pdfBlob } from "@/lib/pdf";
import { asNumber, csvOutput, parseTable } from "@/lib/table";
import type { Values } from "@/components/tool/Runner";
import { define } from "./define";

const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

export const heading = (text: string, size = 20): Block => ({ type: "text", size, runs: [{ text, bold: true }] });
export const para = (text: string, bold = false): Block => ({ type: "text", runs: [{ text: text || " ", bold }] });
export const lines = (text: string): Block[] => text.split("\n").map((t) => ({ type: "text", runs: [{ text: t || " " }], gap: 1 }));
export const pdfFile = async (name: string, blocks: Block[]): Promise<Output> => ({ name: `${name}.pdf`, blob: await pdfBlob(await flowToPdf(blocks)) });

/** One item per line, with fields separated by commas. */
const items = (values: Values, columns: string[]) => {
  if (!String(values.items).trim()) throw new Error(`Add at least one line: ${columns.join(", ")}.`);
  return parseTable(`${columns.join(",")}\n${values.items}`).rows.map((r) => r.map((c) => c.trim()));
};
const number = (s: string, what: string) => {
  const n = asNumber(s);
  if (!Number.isFinite(n)) throw new Error(`"${s}" is not a number (${what}).`);
  return n;
};

const calc = (slug: string, fields: [string, string, number][], work: (n: Record<string, number>) => Record<string, string | number>) =>
  define({
    slug,
    live: true,
    fields: fields.map(([key, label, value]) => ({ key, label, type: "number" as const, value })),
    run({ values }) {
      return { node: <Stats data={work(Object.fromEntries(fields.map(([k]) => [k, Number(values[k]) || 0])))} /> };
    },
  });

const field = (key: string, label: string, value = "") => ({ key, label, type: "text" as const, value });
const area = (key: string, label: string, value = "") => ({ key, label, type: "textarea" as const, value });

const contracts: Record<string, { title: string; clauses: (v: Values) => [string, string][] }> = {
  nda: {
    title: "Mutual Non-Disclosure Agreement",
    clauses: (v) => [
      ["Purpose", `The parties wish to share information in order to ${v.scope}.`],
      ["Confidential information", "Any information one party discloses to the other that is marked as confidential, or that a reasonable person would understand to be confidential."],
      ["Obligations", "Each party will use the other's confidential information only for the purpose above, protect it with reasonable care, and share it only with people who need it and are bound to keep it confidential."],
      ["Exclusions", "These duties do not apply to information that is or becomes public without fault, was already lawfully known, is independently developed, or is lawfully received from a third party. A disclosure required by law is permitted after notice where lawful."],
      ["Term", `This agreement lasts ${v.term} from the date above. Duties for information already shared continue after it ends.`],
      ["Return", "On request, each party will return or destroy the other's confidential information."],
    ],
  },
  freelance: {
    title: "Freelance Services Agreement",
    clauses: (v) => [
      ["Services", `The provider will ${v.scope}.`],
      ["Fees", `The client will pay ${v.payment}. Invoices are due within 14 days.`],
      ["Term and termination", `The agreement runs for ${v.term}. Either party may end it with 14 days written notice. Work done up to that date is payable.`],
      ["Ownership", "When fees are paid in full, the client owns the work created for them. The provider keeps ownership of pre-existing tools and know-how, and grants a licence to use any of them contained in the work."],
      ["Independent contractor", "The provider is not an employee and is responsible for their own taxes and insurance."],
      ["Liability", "Neither party is liable for indirect losses. Total liability is limited to the fees paid under this agreement."],
    ],
  },
  rental: {
    title: "Equipment Rental Agreement",
    clauses: (v) => [
      ["Equipment", `The owner rents to the renter: ${v.scope}.`],
      ["Period", `The rental lasts ${v.term} from the date above.`],
      ["Charges", `The renter will pay ${v.payment}.`],
      ["Care", "The renter will use the equipment safely, keep it in good condition and return it as received apart from normal wear."],
      ["Loss and damage", "The renter pays reasonable repair or replacement costs for loss or damage during the rental."],
    ],
  },
};

export default Object.fromEntries([
  define({
    slug: "simple-bill",
    fields: [field("business", "Your business name"), field("customer", "Customer"), field("currency", "Currency code", "INR"), area("items", "Items: name, quantity, price", "Tea, 2, 20\nSandwich, 1, 80")],
    action: "Create bill",
    async run({ values }) {
      const rows = items(values, ["name", "quantity", "price"]).map(([name, q, p]) => [name, number(q, "quantity"), number(p, "price")] as const);
      const total = rows.reduce((s, [, q, p]) => s + q * p, 0);
      return { files: [await pdfFile("bill", [heading(String(values.business) || "Bill"), para(`Date: ${today()}${values.customer ? `\nCustomer: ${values.customer}` : ""}`), { type: "table", rows: [["Item", "Qty", "Price", "Amount"], ...rows.map(([n, q, p]) => [n, String(q), money(p), money(q * p)])] }, heading(`Total: ${values.currency} ${money(total)}`, 14)])], note: `Total ${values.currency} ${money(total)}` };
    },
  }),
  define({
    slug: "expense-report",
    fields: [field("name", "Name"), field("period", "Period", "December 2026"), field("currency", "Currency code", "INR"), area("items", "Expenses: date, category, description, amount", "2026-12-01, Travel, Taxi to client, 450\n2026-12-02, Meals, Team lunch, 1200\n2026-12-03, Travel, Train, 300")],
    action: "Create report",
    async run({ values }) {
      const rows = items(values, ["date", "category", "description", "amount"]).map(([d, c, text, a]) => ({ d, c, text, a: number(a, "amount") }));
      const total = rows.reduce((s, r) => s + r.a, 0);
      const by = new Map<string, number>();
      rows.forEach((r) => by.set(r.c, (by.get(r.c) ?? 0) + r.a));
      const table = { head: ["Date", "Category", "Description", "Amount"], rows: rows.map((r) => [r.d, r.c, r.text, r.a.toFixed(2)]) };
      const pdf = await pdfFile("expense-report", [heading("Expense report"), para(`${values.name}\n${values.period}`), { type: "table", rows: [table.head, ...table.rows] }, heading("By category", 13), { type: "table", rows: [["Category", "Total"], ...[...by].map(([c, a]) => [c, money(a)])] }, heading(`Total: ${values.currency} ${money(total)}`, 14), para("\nSignature: ______________________")]);
      return { files: [pdf, csvOutput("expenses.csv", table)], note: `Total ${values.currency} ${money(total)}` };
    },
  }),
  define({
    slug: "packing-slip",
    fields: [field("order", "Order number", "1001"), area("from", "From"), area("to", "Ship to"), area("items", "Items: description, SKU, quantity", "Notebook, NB-01, 3\nPen set, PS-07, 1")],
    action: "Create slip",
    async run({ values }) {
      const rows = items(values, ["description", "sku", "quantity"]).map((r) => r.slice(0, 3));
      const count = rows.reduce((s, r) => s + number(r[2], "quantity"), 0);
      return { files: [await pdfFile("packing-slip", [heading("Packing slip"), para(`Order ${values.order} · ${today()}`), heading("From", 12), ...lines(String(values.from)), heading("Ship to", 12), ...lines(String(values.to)), { type: "table", rows: [["Description", "SKU", "Qty"], ...rows] }, para(`Total items: ${count}`, true), para("Packed by: ______________   Checked by: ______________")])] };
    },
  }),
  define({
    slug: "contract-generator",
    fields: [
      { key: "kind", label: "Template", type: "select", value: "nda", options: Object.entries(contracts).map(([k, c]) => [k, c.title]) },
      field("a", "First party (full legal name)"),
      field("b", "Second party (full legal name)"),
      field("date", "Effective date", ""),
      field("scope", "Purpose, services or equipment", "discuss a possible partnership"),
      field("term", "How long it lasts", "two years"),
      field("payment", "Payment terms", "the agreed fee"),
      field("law", "Governing law", ""),
    ],
    action: "Create contract",
    note: "A plain starting template, not legal advice. Have a qualified lawyer check anything that matters.",
    async run({ values }) {
      if (!values.a || !values.b) throw new Error("Enter both parties.");
      const c = contracts[String(values.kind)];
      const blocks: Block[] = [heading(c.title), para(`This agreement is made on ${values.date || today()} between ${values.a} and ${values.b}.`)];
      const clauses = [...c.clauses(values), ["General", `${values.law ? `The law of ${values.law} applies. ` : ""}This is the whole agreement on its subject. Changes must be in writing and signed by both parties.`] as [string, string]];
      clauses.forEach(([title, text], i) => blocks.push(heading(`${i + 1}. ${title}`, 12), para(text)));
      for (const party of [values.a, values.b]) blocks.push(para(`\n\nSignature: ______________________\nName: ${party}\nDate: ______________`));
      const text = [c.title, `Between ${values.a} and ${values.b}`, ...clauses.map(([t, x], i) => `${i + 1}. ${t}\n${x}`)].join("\n\n");
      return { files: [await pdfFile("contract", blocks), { name: "contract.txt", blob: textBlob(text) }] };
    },
  }),
  calc("profit-margin-calculator", [["cost", "Cost", 60], ["price", "Selling price", 100]], ({ cost, price }) => ({ Profit: money(price - cost), "Margin %": price ? (((price - cost) / price) * 100).toFixed(2) : "0", "Markup %": cost ? (((price - cost) / cost) * 100).toFixed(2) : "0" })),
  calc("markup-calculator", [["cost", "Cost", 60], ["markup", "Markup %", 40], ["tax", "Tax %", 0]], ({ cost, markup, tax }) => {
    const price = cost * (1 + markup / 100);
    return { "Selling price": money(price), "With tax": money(price * (1 + tax / 100)), Profit: money(price - cost), "Margin %": price ? (((price - cost) / price) * 100).toFixed(2) : "0" };
  }),
  calc("break-even-calculator", [["fixed", "Fixed costs", 50000], ["price", "Price per unit", 250], ["variable", "Variable cost per unit", 150]], ({ fixed, price, variable }) => {
    if (price <= variable) throw new Error("The price must be higher than the variable cost, or you never break even.");
    const units = Math.ceil(fixed / (price - variable));
    return { "Units to break even": units.toLocaleString(), "Revenue at that point": money(units * price), "Contribution per unit": money(price - variable), "Contribution margin %": (((price - variable) / price) * 100).toFixed(1) };
  }),
]);
