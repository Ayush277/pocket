"use client";

import { GitFork, GitPullRequest, Star } from "lucide-react";
import { useT } from "@/lib/i18n";
import { contributingUrl, repoUrl } from "@/lib/site";
import { BorderBeam } from "./vengeance/border-beam";

export function OpenSource() {
  const t = useT();
  const link = "btn max-sm:w-full";
  return (
    <div className="card relative rounded-2xl p-5 sm:p-6">
      <BorderBeam duration={12} />
      <p className="eyebrow">MIT</p>
      <h3 className="mt-1 text-2xl font-semibold tracking-tight">{t("openSource")}</h3>
      <p className="mt-2 max-w-2xl text-muted-foreground">{t("openText")}</p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <a className={`${link} btn-primary`} href={repoUrl} target="_blank" rel="noreferrer"><Star className="size-4" aria-hidden /> GitHub</a>
        <a className={link} href={`${repoUrl}/fork`} target="_blank" rel="noreferrer"><GitFork className="size-4" aria-hidden /> Fork</a>
        <a className={link} href={contributingUrl} target="_blank" rel="noreferrer"><GitPullRequest className="size-4" aria-hidden /> {t("contribute")}</a>
      </div>
    </div>
  );
}
