/** Readers for office formats (all are ZIP files of XML) and a minimal Word writer. */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Block } from "./flow";
import { bytesBlob } from "./files";

export async function openZip(file: Blob) {
  try {
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
    return {
      names: Object.keys(entries),
      bytes: (name: string) => entries[name],
      xml: (name: string) => (entries[name] ? new DOMParser().parseFromString(strFromU8(entries[name]), "application/xml") : undefined),
    };
  } catch {
    throw new Error("This file is not a valid office document. Older .doc, .xls and .ppt files are not supported.");
  }
}

export const tags = (node: Document | Element | undefined, name: string) => (node ? [...node.getElementsByTagName(name)] : []);
const byNumber = (a: string, b: string) => Number(a.match(/(\d+)\.xml$/)?.[1]) - Number(b.match(/(\d+)\.xml$/)?.[1]);

async function spreadsheet(file: Blob): Promise<Block[]> {
  const zip = await openZip(file);
  const shared = tags(zip.xml("xl/sharedStrings.xml"), "si").map((si) => tags(si, "t").map((t) => t.textContent).join(""));
  const names = tags(zip.xml("xl/workbook.xml"), "sheet").map((s) => s.getAttribute("name") ?? "Sheet");
  const sheets = zip.names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort(byNumber);
  return sheets.flatMap((path, i): Block[] => {
    const rows = tags(zip.xml(path), "row").slice(0, 2000).map((row) => {
      const cells: string[] = [];
      for (const c of tags(row, "c")) {
        const letters = c.getAttribute("r")?.match(/^[A-Z]+/)?.[0] ?? "";
        const column = [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const type = c.getAttribute("t");
        const raw = tags(c, type === "inlineStr" ? "t" : "v")[0]?.textContent ?? "";
        cells[column < 0 ? cells.length : Math.min(column, 40)] = type === "s" ? (shared[Number(raw)] ?? "") : raw;
      }
      return Array.from(cells, (c) => c ?? "");
    });
    return [
      ...(i ? [{ type: "break" } as Block] : []),
      { type: "text", runs: [{ text: names[i] ?? `Sheet ${i + 1}`, bold: true }], size: 14 },
      ...(rows.length ? [{ type: "table", rows } as Block] : []),
    ];
  });
}

async function openDocument(file: Blob): Promise<Block[]> {
  const doc = (await openZip(file)).xml("content.xml");
  if (!doc) throw new Error("This OpenDocument file has no content.");
  const blocks: Block[] = [];
  const walk = (node: Element) => {
    const name = node.tagName;
    if (name === "table:table") {
      const rows = tags(node, "table:table-row").slice(0, 2000).map((r) => tags(r, "table:table-cell").slice(0, 40).map((c) => c.textContent ?? ""));
      return void blocks.push({ type: "table", rows: rows.filter((r) => r.some(Boolean)) });
    }
    if (name === "draw:page" && blocks.length) blocks.push({ type: "break" });
    if (name === "text:h") return void blocks.push({ type: "text", size: 15, runs: [{ text: node.textContent ?? "", bold: true }] });
    if (name === "text:p") return void blocks.push({ type: "text", runs: [{ text: node.textContent || " " }] });
    [...node.children].forEach(walk);
  };
  walk(doc.documentElement);
  return blocks;
}

/** Strips RTF control words, keeping paragraphs and plain text. */
function rtf(source: string): Block[] {
  let depth = 0;
  let skip = 0;
  let text = "";
  const pattern = /\\'([0-9a-f]{2})|\\u(-?\d+)\??|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|([^\\{}]+)/gi;
  for (let m; (m = pattern.exec(source)); ) {
    const [, hex, uni, word, , symbol, brace, plain] = m;
    if (brace === "{") depth++;
    else if (brace === "}") {
      if (skip === depth) skip = 0;
      depth--;
    } else if (word && /^(fonttbl|colortbl|stylesheet|info|pict|header|footer)$/.test(word)) skip ||= depth;
    else if (symbol === "*") skip ||= depth;
    else if (skip) continue;
    else if (word === "par" || word === "line") text += "\n";
    else if (word === "tab") text += "\t";
    else if (hex) text += String.fromCharCode(parseInt(hex, 16));
    else if (uni) text += String.fromCharCode((Number(uni) + 65536) % 65536);
    else if (symbol && "\\{}".includes(symbol)) text += symbol;
    else if (plain) text += plain.replace(/[\r\n]/g, "");
  }
  return text.split("\n").map((line) => ({ type: "text", runs: [{ text: line || " " }], gap: 2 }));
}

export async function officeToBlocks(file: File): Promise<Block[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "xlsx") return spreadsheet(file);
  if (ext === "odt" || ext === "ods" || ext === "odp") return openDocument(file);
  if (ext === "rtf") return rtf(await file.text());
  throw new Error("Choose an .xlsx, .odt, .ods, .odp or .rtf file.");
}

export type Paragraph = { text: string; heading?: boolean; pageBreak?: boolean };

const escape = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function writeDocx(paragraphs: Paragraph[]) {
  const body = paragraphs
    .map((p) => `<w:p><w:pPr>${p.pageBreak ? "<w:pageBreakBefore/>" : ""}<w:spacing w:after="120"/></w:pPr><w:r><w:rPr>${p.heading ? '<w:b/><w:sz w:val="30"/>' : ""}</w:rPr><w:t xml:space="preserve">${escape(p.text)}</w:t></w:r></w:p>`)
    .join("");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return bytesBlob(
    zipSync({
      "[Content_Types].xml": strToU8(`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
      "_rels/.rels": strToU8(`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
      "word/document.xml": strToU8(`${head}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`),
    }),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
}
