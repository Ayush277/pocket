"use client";

import Link from "next/link";
import { CaretField } from "@/components/relic/caret-field";
import { RewriteText } from "@/components/relic/rewrite-text";
import { InteractiveHoverButton } from "@/components/vengeance/interactive-hover-button";
import { useT } from "@/lib/i18n";
import { repoUrl } from "@/lib/site";
import { tools } from "@/registry/tools";

export function Hero() {
  const t = useT();
  const words = t("heroWords").split("|");
  return (
    <div className="relative -mx-4 -mt-8 overflow-hidden px-4 pb-2 pt-10 text-center md:-mx-8 md:px-8 md:pb-6 md:pt-20">
      <span aria-hidden className="aurora" />
      <CaretField className="absolute inset-0 -z-0 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]" />
      <div className="relative">
        <Link href="/video/" className="mb-8 inline-flex items-center gap-2 rounded-full border bg-background/70 py-1 pl-1 pr-3 text-xs text-muted-foreground backdrop-blur">
          <span className="rounded-full bg-primary px-2 py-0.5 font-medium text-primary-foreground">New</span> Video studio →
        </Link>
        <h1 className="page-enter mx-auto max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl lg:text-6xl">
          {t("heroLead")}
          <span className="block min-h-[1.25em] font-serif font-normal italic text-muted-foreground">
            <RewriteText key={words[0]} words={words} />
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{t("heroText")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <InteractiveHoverButton onClick={() => dispatchEvent(new Event("pocket:search"))}>
            {t("browse")} · {tools.length}
          </InteractiveHoverButton>
          <a className="btn !rounded-full" href={repoUrl} target="_blank" rel="noreferrer">GitHub ↗</a>
        </div>
      </div>
    </div>
  );
}
