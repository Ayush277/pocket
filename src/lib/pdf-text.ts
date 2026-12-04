import type { Reader } from "./pdf";

export type Line = { text: string; size: number; y: number };

/** The lines of one page, in reading order, with their font size. */
export async function pageLines(doc: Reader, index: number): Promise<Line[]> {
  const content = await (await doc.getPage(index + 1)).getTextContent();
  const lines: Line[] = [];
  let text = "";
  let size = 0;
  let y = 0;
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const height = Math.hypot(item.transform[2], item.transform[3]);
    if (text && Math.abs(item.transform[5] - y) > Math.max(2, size * 0.5)) {
      lines.push({ text: text.trim(), size, y });
      text = "";
      size = 0;
    }
    if (item.str) {
      text += item.str;
      size = Math.max(size, height);
      y = item.transform[5];
    }
    if (item.hasEOL && text) {
      lines.push({ text: text.trim(), size, y });
      text = "";
      size = 0;
    }
  }
  if (text.trim()) lines.push({ text: text.trim(), size, y });
  return lines.filter((l) => l.text);
}

/** Joins lines into paragraphs and marks larger text as headings. */
export function paragraphs(lines: Line[]) {
  const sizes = lines.map((l) => l.size).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] ?? 10;
  const out: { text: string; heading: boolean }[] = [];
  let last: Line | undefined;
  for (const line of lines) {
    const heading = line.size > body * 1.25;
    const previous = out.at(-1);
    if (previous && last && !heading && !previous.heading && Math.abs(last.y - line.y) < line.size * 1.7 && !/[.!?:]$/.test(previous.text)) previous.text += ` ${line.text}`;
    else out.push({ text: line.text, heading });
    last = line;
  }
  return out;
}
