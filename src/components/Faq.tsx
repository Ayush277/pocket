"use client";

import { FoldAccordion } from "./relic/fold-accordion";

export function Faq({ items }: { items: string[][] }) {
  return <FoldAccordion variant="separated" items={items.map(([title, content]) => ({ value: title, title, content }))} />;
}
