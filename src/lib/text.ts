export function textStats(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return {
    Words: words,
    Characters: [...text].length,
    "Without spaces": [...text.replace(/\s/g, "")].length,
    Sentences: (text.match(/[^.!?。]+[.!?。]*/g) ?? []).filter((s) => s.trim()).length,
    Lines: text ? text.split("\n").length : 0,
    Paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    "Reading time": `${Math.ceil(words / 225)} min`,
    Bytes: new TextEncoder().encode(text).length,
  };
}

export const redactions: [string, string, RegExp][] = [
  ["email", "Email addresses", /[\w.+-]+@[\w-]+(\.[\w-]+)+/g],
  ["card", "Card-like numbers", /\b(?:\d[ -]?){12,18}\d\b/g],
  ["phone", "Phone numbers", /(?<![\w])\+?\d[\d ().-]{7,}\d(?![\w])/g],
  ["ip", "IP addresses", /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ["url", "Links", /\bhttps?:\/\/\S+/g],
];
