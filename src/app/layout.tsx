import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/shell/AppShell";
import { base, siteName, siteUrl, tagline } from "@/lib/site";
import { themeScript } from "@/lib/theme";
import hosting from "../../vercel.json";
import "./globals.css";

// The same policy the host sends as a header, repeated in the page for hosts that cannot set headers.
// It is there to stop connections to other sites; the AI engine still needs eval.
// "frame-ancestors" only works as a header. Development needs eval and a live socket, so it goes without.
const policy = hosting.headers[0].headers.find((h) => h.key === "Content-Security-Policy")!.value.replace(/;\s*frame-ancestors[^;]*/, "");

const geist = localFont({ src: "./geist.woff2", variable: "--font-geist", weight: "100 900" });
const serif = localFont({ src: "./serif.woff2", variable: "--font-serif-italic", style: "italic" });

export const metadata: Metadata = {
  metadataBase: new URL(`${siteUrl}/`),
  title: { default: `${siteName}: ${tagline}`, template: `%s | ${siteName}` },
  description: "Browser tools for PDFs, images, video, audio, data and text. Files are processed on your own device.",
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icon.svg`, apple: `${base}/icon-180.png` },
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "default" },
  openGraph: { title: siteName, description: tagline, siteName },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={policy} />}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
