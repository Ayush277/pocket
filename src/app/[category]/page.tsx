import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryList } from "@/components/CategoryList";
import { PageTitle, Section } from "@/components/ui";
import { categories, getCategory } from "@/registry/categories";
import { toolsIn } from "@/registry/tools";

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => categories.map((c) => ({ category: c.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = getCategory((await params).category);
  return { title: c && `${c.name} tools`, description: c?.description };
}

export default async function CategoryPage({ params }: Props) {
  const category = getCategory((await params).category);
  if (!category) notFound();
  return (
    <>
      <PageTitle title={`${category.name} tools`}>{category.description} {toolsIn(category.slug).length} tools.</PageTitle>
      <CategoryList key={category.slug} category={category.slug} />
      <Section title="Other categories">
        <div className="flex flex-wrap gap-2">
          {categories.filter((c) => c.slug !== category.slug).map((c) => <Link key={c.slug} href={`/${c.slug}/`} className="btn">{c.name}</Link>)}
        </div>
      </Section>
    </>
  );
}
