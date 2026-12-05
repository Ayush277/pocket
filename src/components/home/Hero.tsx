"use client";

import Link from "next/link";
import { RewriteText } from "@/components/relic/rewrite-text";
import { InteractiveHoverButton } from "@/components/vengeance/interactive-hover-button";
import { useT } from "@/lib/i18n";
import { repoUrl } from "@/lib/site";
import { tools } from "@/registry/tools";

export function Hero() {
  const t = useT();
  const words = t("heroWords").split("|");
  return (
    <div className="flex flex-col items-center pb-4 pt-4 text-center md:pb-8 md:pt-14">
      <Link href="/video/" className="glass mb-6 inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs text-muted-foreground md:mb-8">
        <span className="rounded-full bg-brand px-2 py-0.5 font-medium text-brand-foreground">New</span> Video studio →
      </Link>
      <h1 className="page-enter max-w-3xl text-balance text-4xl font-semibold leading-[1.1] tracking-tight md:text-5xl lg:text-6xl">
        {t("heroLead")}
        <span className="block min-h-[1.2em] font-serif font-normal italic text-brand">
          <RewriteText key={words[0]} words={words} />
        </span>
      </h1>
      <p className="mt-4 max-w-xl text-balance text-muted-foreground md:text-lg">{t("heroText")}</p>
      <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 min-[400px]:w-auto min-[400px]:flex-row">
        <InteractiveHoverButton onClick={() => dispatchEvent(new Event("pocket:search"))}>
          {t("browse")} · {tools.length}
        </InteractiveHoverButton>
        <a className="btn glass !min-h-11 !rounded-full !px-6" href={repoUrl} target="_blank" rel="noreferrer">GitHub ↗</a>
      </div>
    </div>
  );
}
