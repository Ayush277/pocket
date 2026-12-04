import Link from "next/link";
import { Hero } from "@/components/home/Hero";
import { Favorites, RecentFiles } from "@/components/home/Lists";
import { UniversalDrop } from "@/components/home/UniversalDrop";
import { ElasticDivider } from "@/components/relic/elastic-divider";
import { HowItWorks } from "@/components/HowItWorks";
import { OpenSource } from "@/components/OpenSource";
import { Support } from "@/components/Support";
import { CategoryGrid } from "@/components/vengeance/category-grid";
import { SocialLinks } from "@/components/vengeance/social-flip";
import { StatsCounter } from "@/components/vengeance/stats-counter";
import { Section, ToolGrid } from "@/components/ui";
import { T } from "@/lib/i18n";
import { contact, repoUrl } from "@/lib/site";
import { categories } from "@/registry/categories";
import { getTool, tools } from "@/registry/tools";

const quick = ["pdf-studio", "merge-pdf", "compress-pdf", "image-compressor", "background-remover", "video-compressor", "automatic-subtitles", "speech-to-text", "ocr-pdf", "workflow-builder", "json-formatter", "password-generator"].map((s) => getTool(s)!);

export default function Home() {
  return (
    <>
      <Hero />
      <UniversalDrop />
      <dl className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3">
        {([["tools", tools.length], ["categories", categories.length], ["uploads", 0]] as const).map(([k, v]) => (
          <div key={k} className="card spot p-3 sm:p-4">
            <dt className="eyebrow"><T k={k} /></dt>
            <dd className="mt-1 text-2xl font-semibold sm:text-3xl"><StatsCounter value={v} /></dd>
          </div>
        ))}
      </dl>
      <Section title={<T k="categories" />}><CategoryGrid /></Section>
      <Section title={<T k="quick" />}><ToolGrid tools={quick} glow /></Section>
      <Section title={<T k="how" />}><HowItWorks /></Section>
      <Section title={<T k="recentFiles" />}>
        <RecentFiles limit={4} />
        <Link href="/recent/" className="mt-3 inline-block text-sm text-muted-foreground underline">All recent files</Link>
      </Section>
      <Section title={<T k="favorites" />}><Favorites /></Section>
      <Section title={<T k="privacy" />}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[["No uploads", "Files are read and processed in this tab."], ["No account", "Nothing to sign in to, no watermarks."], ["Works offline", "The app is cached after your first visit."]].map(([t, d]) => (
            <div key={t} className="card spot p-4"><p className="font-medium">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
          ))}
        </div>
        <Link href="/privacy/" className="mt-3 inline-block text-sm text-muted-foreground underline">How it works</Link>
      </Section>
      <section className="mt-12"><OpenSource /></section>
      <div className="mt-14"><ElasticDivider /></div>
      <footer className="flex flex-col items-center gap-6 py-8 text-center text-sm text-muted-foreground">
        <SocialLinks hide={["LeetCode", "Instagram"]} />
        <Support />
        <p>Sponsor slots · <T k="upcoming" /></p>
        <p>Nothing you open leaves your device. Made by <a className="underline" href={contact[0].href} target="_blank" rel="noreferrer">Ayush Kumar</a> · Open source under the <a className="underline" href={`${repoUrl}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT licence</a></p>
        <p>UI components by <a className="underline" href="https://www.vengeanceui.com" target="_blank" rel="noreferrer">Vengeance UI</a>, <a className="underline" href="https://relic-ui.vercel.app" target="_blank" rel="noreferrer">Relic UI</a> and <a className="underline" href="https://uiverse.io" target="_blank" rel="noreferrer">Uiverse</a></p>
        <p data-reveal aria-hidden className="wordmark">Pocket</p>
      </footer>
    </>
  );
}
