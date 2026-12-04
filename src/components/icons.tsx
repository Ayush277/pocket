import { AudioLines, Braces, Briefcase, Calculator, Clapperboard, FileText, FolderArchive, GraduationCap, Image as Picture, Palette, Share2, ShieldCheck, Table2, Type, type LucideIcon } from "lucide-react";
import type { CategorySlug } from "@/registry/categories";

export const categoryIcons: Record<CategorySlug, LucideIcon> = {
  images: Picture, pdf: FileText, data: Table2, developer: Braces, text: Type, design: Palette, files: FolderArchive,
  utilities: Calculator, business: Briefcase, social: Share2, security: ShieldCheck, video: Clapperboard, audio: AudioLines, career: GraduationCap,
};

const path = {
  GitHub: "M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.22.48-2.69-1.07-2.69-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z",
  LinkedIn: "M1 5.8h3.1V15H1V5.8ZM2.55 1.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM6 5.8h2.97v1.26h.04c.41-.74 1.42-1.52 2.93-1.52 3.14 0 3.72 1.98 3.72 4.56V15h-3.1v-4.34c0-1.04-.02-2.37-1.48-2.37-1.49 0-1.72 1.12-1.72 2.29V15H6V5.8Z",
  Instagram: "M4.6 1h6.8A3.6 3.6 0 0 1 15 4.6v6.8a3.6 3.6 0 0 1-3.6 3.6H4.6A3.6 3.6 0 0 1 1 11.4V4.6A3.6 3.6 0 0 1 4.6 1Zm0 1.5a2.1 2.1 0 0 0-2.1 2.1v6.8c0 1.16.94 2.1 2.1 2.1h6.8a2.1 2.1 0 0 0 2.1-2.1V4.6a2.1 2.1 0 0 0-2.1-2.1H4.6ZM8 4.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2Zm0 1.5a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Zm3.85-2.65a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z",
  LeetCode: "M9.9.6 11 1.7 6.2 6.6a1.5 1.5 0 0 0 0 2.1l2.9 3a1.5 1.5 0 0 0 2.1 0l1.4-1.4 1.1 1.1-1.4 1.4a3.1 3.1 0 0 1-4.3 0L5.1 9.8a3.1 3.1 0 0 1 0-4.3L9.9.6ZM6.600 7.100h8.4v1.5H6.6V7.1ZM3.2 9.9l1.2 1-1 1.1 2 2a1.5 1.5 0 0 0 2.1 0l.5-.5 1.1 1.1-.5.5a3.1 3.1 0 0 1-4.3 0l-2-2a3.1 3.1 0 0 1 0-4.3l.9 1.1Z",
  Portfolio: "M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0Zm2.4 8.75H5.6c.15 2.5 1.2 4.7 2.4 5.7 1.2-1 2.25-3.2 2.4-5.7Zm-6.3 0H1.55a6.5 6.5 0 0 0 4.2 5.35C4.8 12.7 4.2 10.8 4.1 8.75Zm10.35 0H11.9c-.1 2.05-.7 3.95-1.65 5.35a6.5 6.5 0 0 0 4.2-5.35ZM5.75 1.9a6.5 6.5 0 0 0-4.2 5.35H4.1c.1-2.05.7-3.95 1.65-5.35ZM8 1.55c-1.2 1-2.25 3.2-2.4 5.7h4.8c-.15-2.5-1.2-4.7-2.4-5.7Zm2.25.35c.95 1.4 1.55 3.3 1.65 5.35h2.55a6.5 6.5 0 0 0-4.2-5.35Z",
};

export function BrandIcon({ name, className = "size-4" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`fill-current ${className}`} aria-hidden>
      <path d={path[name as keyof typeof path] ?? path.Portfolio} />
    </svg>
  );
}
