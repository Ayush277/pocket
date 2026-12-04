import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { Support } from "@/components/Support";
import { PageTitle, Section } from "@/components/ui";
import { contact, repoUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Contact" };

export default function Page() {
  return (
    <>
      <PageTitle title="Contact" eyebrow="Say hello">Report a bug or request a tool.</PageTitle>
      <ul className="grid gap-3 sm:grid-cols-2">
        {[...contact, { label: "Report a bug", href: `${repoUrl}/issues`, detail: "Open an issue on GitHub" }].map((c) => (
          <li key={c.href} className="uv-glow rounded-2xl">
            <a href={c.href} target="_blank" rel="noreferrer" className="card flex items-center justify-between gap-3 p-5">
              <span><span className="block font-medium">{c.label}</span><span className="text-sm text-muted-foreground">{c.detail}</span></span>
              <ArrowUpRight className="size-5" />
            </a>
          </li>
        ))}
      </ul>
      <Section title="Support"><Support /></Section>
    </>
  );
}
