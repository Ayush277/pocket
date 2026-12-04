"use client";

import { useEffect, useState, type ComponentType } from "react";
import { visit } from "@/lib/store";
import { getTool } from "@/registry/tools";
import { loaders } from "@/tools";
import { errorText } from "./ui";

export function ToolHost({ slug }: { slug: string }) {
  const [Tool, setTool] = useState<ComponentType | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    visit(slug);
    loaders[getTool(slug)!.category]()
      .then((m) => setTool(() => m.default[slug] ?? null))
      .catch((e) => setError(errorText(e)));
  }, [slug]);
  if (error) return <p role="alert" className="card p-4 text-destructive">This tool could not load: {error}</p>;
  return <div data-tool={slug}>{Tool ? <Tool /> : <div role="status" className="card grid place-items-center p-8"><span className="uv-spinner" aria-hidden /><span className="sr-only">Loading tool…</span></div>}</div>;
}
