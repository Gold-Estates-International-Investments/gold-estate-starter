import { useEffect, useState } from "react";
import { largePhoto } from "@/lib/photo";

/**
 * Project photos that fade into each other, starting with the featured one (the first).
 * Pauses for visitors who prefer less motion and while the tab is hidden.
 */
export function ProjectFade({
  images,
  alt,
  interval = 5000,
  className = "",
  eager = false,
}: {
  images: string[];
  alt: string;
  interval?: number;
  className?: string;
  eager?: boolean;
}) {
  const [shown, setShown] = useState(0);
  const count = images.length;

  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setShown((i) => (i + 1) % count);
    }, interval);
    return () => window.clearInterval(id);
  }, [count, interval]);

  if (!count) return <div className={`project-fade is-empty ${className}`} aria-hidden="true" />;
  return (
    <div className={`project-fade ${className}`}>
      {images.map((src, i) => (
        <img
          key={src}
          {...largePhoto(src)}
          alt={i === 0 ? alt : ""}
          className={i === shown ? "on" : undefined}
          // The first photo loads right away; the others once the visitor is on the page.
          loading={i === 0 && eager ? "eager" : "lazy"}
          fetchPriority={i === 0 && eager ? "high" : undefined}
          decoding="async"
        />
      ))}
    </div>
  );
}
