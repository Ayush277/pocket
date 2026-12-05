export const siteName = "Pocket";
export const tagline = "Everything you need, in your pocket.";

/** Set at build time when the site is served from a sub-folder, as on GitHub Pages. */
export const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** A file from public/, wherever the site is mounted. */
export const asset = (path: string) => `${base}${path}`;
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3211");

export const repoUrl = "https://github.com/Ayush277/pocket";
export const donateUrl = "https://buymeatea.in/ayushkr27";
export const contact: { label: string; href: string; detail: string }[] = [
  { label: "Portfolio", href: "https://ayushkdev.vercel.app/", detail: "ayushkdev.vercel.app" },
  { label: "GitHub", href: "https://github.com/Ayush277", detail: "github.com/Ayush277" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/ayushkumar277", detail: "linkedin.com/in/ayushkumar277" },
  { label: "LeetCode", href: "https://leetcode.com/u/Happy277/", detail: "leetcode.com/u/Happy277" },
  { label: "Instagram", href: "https://www.instagram.com/ayushkr.27/", detail: "instagram.com/ayushkr.27" },
];
export const contributingUrl = `${repoUrl}/blob/main/CONTRIBUTING.md`;
