/* Tiles that flip over to show the name, after Vengeance UI "social-flip-button", MIT © 2025-2026 Ashutoshx7. */
import { contact } from "@/lib/site";
import { BrandIcon } from "../icons";

export function SocialLinks({ className = "justify-center", hide = [] }: { className?: string; hide?: string[] }) {
  return (
    <ul className={`flex flex-wrap gap-3 ${className}`}>
      {contact.filter((c) => !hide.includes(c.label)).map((c, i) => (
        <li key={c.href} className="pop" style={{ "--i": i } as React.CSSProperties}>
          <a href={c.href} target="_blank" rel="noreferrer me" aria-label={c.label} title={c.label} className="vg-flip block size-12">
            <span className="vg-flip-inner">
              <span className="vg-flip-face card text-foreground"><BrandIcon name={c.label} className="size-5" /></span>
              <span aria-hidden className="vg-flip-face vg-flip-back rounded-2xl bg-primary text-[10px] font-semibold text-primary-foreground">{c.label}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
