import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import { largePhoto } from "@/lib/photo";
import { youtubeId } from "@/lib/youtube";

/**
 * The video of a home (PMS field "Video-URL"), normally a YouTube link (also Shorts and
 * unlisted videos). On the page: the home's photo with a play button. YouTube only loads after
 * that click (speed, and no YouTube cookies before the visitor chooses to play), in a player
 * over the page that starts at once, with sound, in the video's own shape: Shorts upright
 * (9:16), other videos landscape (16:9).
 * Older links still work: Vimeo, a direct .mp4, and Google Drive (being replaced by YouTube).
 */
type Embed = { kind: "iframe" | "file"; src: string; portrait?: boolean; drive?: string };

export function videoEmbed(url: string): Embed | null {
  const yt = youtubeId(url);
  if (yt)
    return {
      kind: "iframe",
      src: `https://www.youtube-nocookie.com/embed/${yt.id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`,
      portrait: yt.shorts,
    };
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (host.endsWith("vimeo.com")) {
    const id = u.pathname.match(/(\d{6,})/)?.[1];
    return id
      ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1` }
      : null;
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? u.searchParams.get("id");
    return id && /^[\w-]+$/.test(id)
      ? { kind: "iframe", src: `https://drive.google.com/file/d/${id}/preview`, drive: id }
      : null;
  }
  if (u.protocol === "https:" && /\.(mp4|webm)$/i.test(u.pathname))
    return { kind: "file", src: u.href };
  return null;
}

export function PropertyVideo({
  url,
  title,
  poster,
  shape,
}: {
  url: string | undefined;
  title: string;
  /** The home's own photo; without one, the video's YouTube still. */
  poster: string | undefined;
  /** From the server (src/lib/video-shape.server.ts): Shorts are upright. */
  shape?: "portrait" | "landscape" | undefined;
}) {
  const { t } = useI18n();
  const v = url ? videoEmbed(url) : null;
  const [open, setOpen] = useState(false);
  const [portrait, setPortrait] = useState(shape === "portrait" || Boolean(v?.portrait));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    // An old Drive link: its shape is only looked up now, after the click.
    if (v?.drive) {
      const img = new Image();
      img.onload = () => setPortrait(img.naturalHeight > img.naturalWidth);
      img.src = `https://drive.google.com/thumbnail?id=${v.drive}&sz=w320`;
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, v?.drive]);

  if (!v) return null;
  const yt = youtubeId(url);
  const still = poster
    ? largePhoto(poster)
    : yt
      ? { src: `https://img.youtube.com/vi/${yt.id}/maxresdefault.jpg` }
      : null;
  return (
    <>
      <button type="button" className="pd-video-card" onClick={() => setOpen(true)}>
        {still && <img {...still} alt="" loading="lazy" decoding="async" />}
        <span className="pd-video-play" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28">
            <path d="M8 5v14l11-7z" fill="currentColor" />
          </svg>
        </span>
        <span className="pd-video-label">{t.detail.watchVideo}</span>
      </button>
      {open && (
        <div
          className="pd-video-pop"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(false)}
        >
          <div
            ref={box}
            tabIndex={-1}
            className={`pd-video-frame${portrait ? " is-portrait" : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            {v.kind === "iframe" ? (
              <iframe
                src={v.src}
                title={title}
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <video
                src={v.src}
                controls
                autoPlay
                playsInline
                title={title}
                onLoadedMetadata={(e) =>
                  setPortrait(e.currentTarget.videoHeight > e.currentTarget.videoWidth)
                }
              />
            )}
          </div>
          <button
            type="button"
            className="pd-video-close"
            aria-label={t.detail.closeVideo}
            onClick={() => setOpen(false)}
          >
            <Icon name="x" />
          </button>
        </div>
      )}
    </>
  );
}
