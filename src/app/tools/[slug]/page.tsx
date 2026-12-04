import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Faq } from "@/components/Faq";
import { T } from "@/lib/i18n";
import { ToolHost } from "@/components/tool/ToolHost";
import { PageTitle, Section, ToolGrid } from "@/components/ui";
import { getCategory } from "@/registry/categories";
import { getTool, tools, toolsIn } from "@/registry/tools";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => tools.map((t) => ({ slug: t.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = getTool((await params).slug);
  return { title: t?.name, description: t && `${t.description} Runs in your browser with no upload.`, keywords: t?.keywords };
}

export default async function ToolPage({ params }: Props) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();
  const category = getCategory(tool.category)!;
  const related = toolsIn(tool.category).filter((t) => t.slug !== tool.slug).slice(0, 3);
  const takesFiles = tool.accepts.length > 0;
  const faq = [
    [`Are my ${takesFiles ? "files" : "entries"} uploaded?`, `No. ${tool.name} runs in your browser on this device.`],
    ["Do I need an account?", "No, and nothing is watermarked."],
    ["Does it work offline?", "Yes, once the app has finished caching after your first visit."],
  ];
  return (
    <>
      <Link href={`/${category.slug}/`} className="eyebrow">{category.name}</Link>
      <div className="flex items-start justify-between gap-3">
        <PageTitle title={tool.name}>{tool.description}</PageTitle>
        <FavoriteButton slug={tool.slug} name={tool.name} className="card" />
      </div>
      <ToolHost key={tool.slug} slug={tool.slug} />
      <Section title={`How to use ${tool.name}`}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>{takesFiles ? "Choose, drop or paste your input." : "Fill in the fields."}</li>
          <li>Adjust the options.</li>
          <li>Copy or download the result.</li>
        </ol>
      </Section>
      <Section title={<T k="questions" />}><Faq items={faq} /></Section>
      {related.length > 0 && <Section title={<T k="related" />}><ToolGrid tools={related} /></Section>}
    </>
  );
}
