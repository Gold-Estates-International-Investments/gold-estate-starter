import { useCallback, useEffect, useRef, useState } from "react";
import { largePhoto, photoProps, PHOTO_WIDTHS } from "@/lib/photo";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";

/**
 * Full-width photo slider at the top of a property page. Swipe or use the arrows; a click
 * on a photo opens it large (lightbox) with keyboard support.
 */
export function PropertySlider({ images, title }: { images: string[]; title: string }) {
  const { t } = useI18n();
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const count = images.length;
  // Photos from the third on start after the page has loaded (or on the first swipe): on a
  // phone they otherwise shared the bandwidth with the first photo, the LCP of the page.
  const [rest, setRest] = useState(false);
  useEffect(() => {
    const show = () => setRest(true);
    if (document.readyState === "complete") return show();
    window.addEventListener("load", show, { once: true });
    return () => window.removeEventListener("load", show);
  }, []);

  // Which photo is at the left edge (for the counter and the arrow states).
  const onScroll = () => {
    if (!rest) setRest(true);
    const el = track.current;
    const first = el?.children[0] as HTMLElement | undefined;
    if (!el || !first) return;
    setCurrent(Math.round(el.scrollLeft / (first.offsetWidth + 4)));
  };
  const go = (d: number) => {
    const el = track.current;
    const first = el?.children[0] as HTMLElement | undefined;
    if (!el || !first) return;
    el.scrollBy({ left: d * (first.offsetWidth + 4), behavior: "smooth" });
  };
  const atEnd = () => {
    const el = track.current;
    return !el || el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
  };

  if (!count) return <div className="pd-slider pd-slider-empty" />;
  return (
    <section className="pd-slider" aria-roledescription="carousel" aria-label={title}>
      <div className="pd-track" ref={track} onScroll={onScroll}>
        {images.map((src, i) => (
          <button
            key={src}
            type="button"
            className="pd-slide"
            onClick={() => setOpen(i)}
            aria-label={`${t.detail.enlarge} – ${i + 1}/${count}`}
          >
            <img
              {...(i < 2 || rest ? largePhoto(src) : {})}
              alt={i === 0 ? title : ""}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : undefined}
              decoding="async"
            />
          </button>
        ))}
      </div>
      {count > 1 && (
        <>
          <button
            type="button"
            className="pd-nav pd-nav-prev"
            aria-label={t.detail.prev}
            onClick={() => go(-1)}
            disabled={current === 0}
          >
            <Icon name="left" />
          </button>
          <button
            type="button"
            className="pd-nav pd-nav-next"
            aria-label={t.detail.next}
            onClick={() => go(1)}
            disabled={current > 0 && atEnd()}
          >
            <Icon name="arrow" />
          </button>
        </>
      )}
      <div className="pd-slider-bar">
        <span className="num" aria-live="polite">
          {Math.min(current + 1, count)} / {count}
        </span>
        <button type="button" onClick={() => setOpen(current)}>
          {t.detail.showAll}
        </button>
      </div>
      {open != null && (
        <Lightbox images={images} title={title} start={open} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

function Lightbox({
  images,
  title,
  start,
  onClose,
}: {
  images: string[];
  title: string;
  start: number;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [i, setI] = useState(start);
  const count = images.length;
  const step = useCallback((d: number) => setI((v) => (v + d + count) % count), [count]);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, step]);

  return (
    <div
      className="pd-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <img
        {...photoProps(images[i] ?? "", "100vw", [PHOTO_WIDTHS.md, PHOTO_WIDTHS.lg])}
        alt={`${title} – ${i + 1}/${count}`}
        onClick={(e) => e.stopPropagation()}
      />
      <span className="pd-lightbox-count num">
        {i + 1} / {count}
      </span>
      <button
        ref={close}
        type="button"
        className="pd-lb-close"
        aria-label={t.detail.close}
        onClick={onClose}
      >
        <Icon name="x" />
      </button>
      {count > 1 && (
        <>
          <button
            type="button"
            className="pd-lb-prev"
            aria-label={t.detail.prev}
            onClick={(e) => {
              e.stopPropagation();
              step(-1);
            }}
          >
            <Icon name="left" />
          </button>
          <button
            type="button"
            className="pd-lb-next"
            aria-label={t.detail.next}
            onClick={(e) => {
              e.stopPropagation();
              step(1);
            }}
          >
            <Icon name="arrow" />
          </button>
        </>
      )}
    </div>
  );
}
