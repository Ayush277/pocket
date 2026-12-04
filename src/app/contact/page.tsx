import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { BrandIcon } from "@/components/icons";
import { OpenSource } from "@/components/OpenSource";
import { Support } from "@/components/Support";
import { PageTitle, Section } from "@/components/ui";
import { contact, repoUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Contact" };

export default function Page() {
  return (
    <>
      <PageTitle title="Contact" eyebrow="Say hello">Report a bug or request a tool.</PageTitle>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[...contact, { label: "Report a bug", href: `${repoUrl}/issues`, detail: "Open an issue on GitHub" }].map((c, i) => (
          <li key={c.href} className="uv-glow pop rounded-2xl" style={{ "--i": i } as React.CSSProperties}>
            <a href={c.href} target="_blank" rel="noreferrer me" className="card spot group flex items-center gap-4 p-4 active:scale-[.98] sm:p-5">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl border bg-muted/50 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110"><BrandIcon name={c.label} className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-medium">{c.label}</span><span className="block truncate text-sm text-muted-foreground">{c.detail}</span></span>
              <ArrowUpRight className="size-5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </li>
        ))}
      </ul>
      <Section title="Contribute"><OpenSource /></Section>
      <Section title="Support"><Support /></Section>
    </>
  );
}
