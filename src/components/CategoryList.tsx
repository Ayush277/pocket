"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { search, toolsIn } from "@/registry/tools";
import { StretchTabs } from "./relic/stretch-tabs";
import { Field } from "./tool/ui";
import { Empty, ToolGrid } from "./ui";

export function CategoryList({ category }: { category: string }) {
  const all = toolsIn(category);
  const kinds = [...new Set(all.flatMap((t) => t.accepts))];
  const { history, favorites } = useStore();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recommended");
  const [kind, setKind] = useState("");
  const rank = (slug: string) => (history.includes(slug) ? history.indexOf(slug) : history.length);
  const list = search(query, all)
    .filter((t) => !kind || t.accepts.includes(kind))
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "recent") return rank(a.slug) - rank(b.slug);
      if (sort === "favorites") return Number(favorites.includes(b.slug)) - Number(favorites.includes(a.slug));
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    });
  return (
    <>
      {kinds.length > 1 && (
        <div className="mb-4 overflow-x-auto">
          <StretchTabs aria-label="Works with" size="sm" value={kind} onValueChange={setKind} items={[{ value: "", label: "All" }, ...kinds.map((k) => ({ value: k, label: k === "any" ? "Any file" : k.toUpperCase() }))]} />
        </div>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Field label="Filter"><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or task" /></Field>
        <Field label="Sort">
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recommended">Recommended</option>
            <option value="favorites">Favorites first</option>
            <option value="recent">Recently used</option>
            <option value="name">A–Z</option>
          </select>
        </Field>
      </div>
      {list.length ? <ToolGrid tools={list} /> : <Empty title="No matches">Try a different filter.</Empty>}
    </>
  );
}
