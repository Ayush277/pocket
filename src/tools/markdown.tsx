"use client";

import DOMPurify from "dompurify";
import { Download } from "lucide-react";
import { marked } from "marked";
import { useEffect, useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { CopyButton, Field } from "@/components/tool/ui";
import { download, textBlob } from "@/lib/files";
import { remember } from "@/lib/recent";

/** Sanitises the HTML and removes anything that would fetch from another server. */
export function render(source: string) {
  const clean = DOMPurify.sanitize(marked.parse(source, { async: false }), {
    FORBID_TAGS: ["style", "form", "iframe", "video", "audio", "source", "svg", "picture"],
    FORBID_ATTR: ["style", "srcset", "background", "poster"],
    RETURN_DOM: true,
  }) as unknown as HTMLElement;
  clean.querySelectorAll("img").forEach((img) => {
    if (!/^data:image\//.test(img.getAttribute("src") ?? "")) img.replaceWith(`[remote image blocked: ${img.alt}]`);
  });
  clean.querySelectorAll("a").forEach((a) => {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
  return clean.innerHTML;
}

export function Markdown() {
  const [source, setSource] = useState("# Hello\n\nWrite **Markdown** on the left.\n\n- Private\n- Instant");
  const [html, setHtml] = useState("");
  useEffect(() => setHtml(render(source)), [source]);
  const page = () => `<!doctype html><meta charset="utf-8"><title>Document</title><body>${html}</body>`;
  return (
    <div className="space-y-4">
      <DropZone kinds={["text"]} compact title="Open a Markdown file" onPick={async ([f]) => { if (f.size < 2e6) { setSource(await f.text()); remember([f], "markdown-editor"); } else alert("Files up to 2 MB can be opened."); }} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Markdown"><textarea name="input" className="input h-96 font-mono text-sm" value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <div>
          <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">Preview</p>
          <div data-result className="card prose-lite h-96 overflow-auto p-4" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => download(textBlob(source, "text/markdown"), "document.md")}><Download className="size-4" /> Markdown</button>
        <button type="button" className="btn" onClick={() => download(textBlob(page(), "text/html"), "document.html")}><Download className="size-4" /> HTML</button>
        <CopyButton text={html} label="Copy HTML" />
      </div>
    </div>
  );
}
