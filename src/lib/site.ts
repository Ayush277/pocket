export const siteName = "Pocket";
export const tagline = "Everything you need, in your pocket.";

/** Set at build time when the site is served from a sub-folder, as on GitHub Pages. */
export const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** A file from public/, wherever the site is mounted. */
export const asset = (path: string) => `${base}${path}`;
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3211");

export const repoUrl = "https://github.com/Ayush277/pocket";
export const contact: { label: string; href: string; detail: string }[] = [
  { label: "Portfolio", href: "https://ayushkdev.vercel.app/", detail: "ayushkdev.vercel.app" },
  { label: "GitHub", href: "https://github.com/Ayush277", detail: "github.com/Ayush277" },
];
