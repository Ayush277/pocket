import Link from "next/link";
import { Hero } from "@/components/home/Hero";
import { Favorites, RecentFiles } from "@/components/home/Lists";
import { UniversalDrop } from "@/components/home/UniversalDrop";
import { ElasticDivider } from "@/components/relic/elastic-divider";
import { Support } from "@/components/Support";
import { Section, ToolGrid } from "@/components/ui";
import { T } from "@/lib/i18n";
import { contact } from "@/lib/site";
import { categories } from "@/registry/categories";
import { getTool, tools, toolsIn } from "@/registry/tools";

const quick = ["pdf-studio", "merge-pdf", "compress-pdf", "image-compressor", "background-remover", "video-compressor", "automatic-subtitles", "speech-to-text", "ocr-pdf", "workflow-builder", "json-formatter", "password-generator"].map((s) => getTool(s)!);

export default function Home() {
  return (
    <>
      <Hero />
      <UniversalDrop />
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {([["tools", tools.length], ["categories", categories.length], ["uploads", 0]] as const).map(([k, v]) => (
          <div key={k} className="card p-4">
            <dt className="eyebrow"><T k={k} /></dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <Section title={<T k="quick" />}><ToolGrid tools={quick} glow /></Section>
      <Section title={<T k="recentFiles" />}>
        <RecentFiles limit={4} />
        <Link href="/recent/" className="mt-3 inline-block text-sm text-muted-foreground underline">All recent files</Link>
      </Section>
      <Section title={<T k="favorites" />}><Favorites /></Section>
      {categories.map((c) => (
        <Section key={c.slug} title={<span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</span>}>
          <ToolGrid tools={toolsIn(c.slug).slice(0, 3)} />
          <Link href={`/${c.slug}/`} className="mt-3 inline-block text-sm text-muted-foreground underline">All {toolsIn(c.slug).length} {c.name} tools</Link>
        </Section>
      ))}
      <Section title={<T k="privacy" />}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[["No uploads", "Files are read and processed in this tab."], ["No account", "Nothing to sign in to, no watermarks."], ["Works offline", "The app is cached after your first visit."]].map(([t, d]) => (
            <div key={t} className="card p-4"><p className="font-medium">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
          ))}
        </div>
        <Link href="/privacy/" className="mt-3 inline-block text-sm text-muted-foreground underline">How it works</Link>
      </Section>
      <div className="mt-14"><ElasticDivider /></div>
      <footer className="flex flex-col items-center gap-6 py-8 text-center text-sm text-muted-foreground">
        <Support />
        <p>Sponsor slots · <T k="upcoming" /></p>
        <p>Nothing you open leaves your device. Made by Ayush · {contact.map((c) => <a key={c.href} href={c.href} target="_blank" rel="noreferrer" className="mx-1 underline">{c.label}</a>)}</p>
        <p>UI components by <a className="underline" href="https://relic-ui.vercel.app" target="_blank" rel="noreferrer">Relic UI</a> and <a className="underline" href="https://uiverse.io" target="_blank" rel="noreferrer">Uiverse</a></p>
      </footer>
    </>
  );
}
