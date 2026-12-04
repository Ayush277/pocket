"use client";

import { Star } from "lucide-react";
import { toggleFavorite, useStore } from "@/lib/store";

export function FavoriteButton({ slug, name, className = "" }: { slug: string; name: string; className?: string }) {
  const on = useStore().favorites.includes(slug);
  return (
    <button type="button" aria-pressed={on} aria-label={`Favorite ${name}`} onClick={() => toggleFavorite(slug)} className={`rounded p-2 ${className}`}>
      <Star className="size-4" fill={on ? "currentColor" : "none"} />
    </button>
  );
}
