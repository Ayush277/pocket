import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";
import { categories } from "@/registry/categories";
import { tools } from "@/registry/tools";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "contact/", "privacy/", ...categories.map((c) => `${c.slug}/`), ...tools.map((t) => `tools/${t.slug}/`)];
  return paths.map((p) => ({ url: `${siteUrl}/${p}` }));
}
