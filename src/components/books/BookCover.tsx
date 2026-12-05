"use client";
import { useEffect, useState } from "react";
import { getImage } from "@/lib/store";

const SPINES = ["#7c2d12", "#1e3a8a", "#14532d", "#581c87", "#7f1d1d", "#134e4a", "#713f12"];

/** Front cover of a book (2:3). Falls back to a plain cloth cover with the title when there is no image. */
export function BookCover({ imageId, src: given, title, author, className = "" }: { imageId?: string; src?: string | null; title: string; author?: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(given ?? null);
  useEffect(() => {
    if (given !== undefined) return setSrc(given);
    if (!imageId) return setSrc(null);
    let on = true;
    getImage(imageId).then((d) => on && setSrc(d));
    return () => {
      on = false;
    };
  }, [imageId, given]);
  const hue = SPINES[[...title].reduce((n, c) => n + c.charCodeAt(0), 0) % SPINES.length];
  return (
    <span className={`relative block aspect-[2/3] overflow-hidden rounded-[3px] rounded-l-[2px] bg-card-3 ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={title} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span className="absolute inset-0 flex flex-col justify-between p-1.5 text-left" style={{ background: `linear-gradient(135deg, ${hue}, #0b0b0b)` }}>
          <span className="line-clamp-4 font-display text-[11px] font-bold uppercase leading-tight text-white/90">{title}</span>
          {author && <span className="line-clamp-2 text-[8px] leading-tight text-white/60">{author}</span>}
        </span>
      )}
      {/* spine crease */}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[5px] bg-gradient-to-r from-black/40 via-white/10 to-transparent" />
    </span>
  );
}
