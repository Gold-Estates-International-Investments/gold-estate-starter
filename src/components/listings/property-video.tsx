import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useI18n } from "@/i18n";
import { largePhoto } from "@/lib/photo";

/**
 * The video of a home (PMS field "Video-URL"): YouTube, Vimeo, a Google Drive file shared with
 * "anyone with the link", or a direct .mp4. On the page: a photo with a play button; a click
 * opens the player over the page, in the video's own shape (portrait videos play upright,
 * without black bars).
 */
export function videoEmbed(
  url: string,
): { kind: "iframe" | "file"; src: string; thumb?: string; portrait?: boolean } | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return yt(u.pathname.slice(1), false);
  if (host.endsWith("youtube.com")) {
    const shorts = u.pathname.match(/\/shorts\/([^/?]+)/)?.[1];
    if (shorts) return yt(shorts, true);
    const id = u.searchParams.get("v") ?? u.pathname.match(/\/(?:embed|live)\/([^/?]+)/)?.[1];
    return yt(id, false);
  }
  if (host.endsWith("vimeo.com")) {
    const id = u.pathname.match(/(\d{6,})/)?.[1];
    return id ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}?dnt=1` } : null;
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? u.searchParams.get("id");
    return id && /^[\w-]+$/.test(id)
      ? {
          kind: "iframe",
          src: `https://drive.google.com/file/d/${id}/preview`,
          // Drive's own still of the video: tells whether it is upright.
          thumb: `https://drive.google.com/thumbnail?id=${id}&sz=w320`,
        }
      : null;
  }
  if (u.protocol === "https:" && /\.(mp4|webm)$/i.test(u.pathname))
    return { kind: "file", src: u.href };
  return null;
}

function yt(id: string | null | undefined, portrait: boolean) {
  return id && /^[\w-]{6,20}$/.test(id)
    ? ({
        kind: "iframe",
        src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1&playsinline=1`,
        portrait,
      } as const)
    : null;
}

export function PropertyVideo({
  url,
  title,
  poster,
}: {
  url: string | undefined;
  title: string;
  poster: string | undefined;
}) {
  const { t } = useI18n();
  const v = url ? videoEmbed(url) : null;
  const [open, setOpen] = useState(false);
  const [portrait, setPortrait] = useState(Boolean(v?.portrait));
  const box = useRef<HTMLDivElement>(null);

  // The shape of a Drive video, from its still (only in the browser, after the page is shown).
  useEffect(() => {
    if (!v?.thumb) return;
    const img = new Image();
    img.onload = () => setPortrait(img.naturalHeight > img.naturalWidth);
    img.src = v.thumb;
  }, [v?.thumb]);

  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  if (!v) return null;
  return (
    <>
      <button type="button" className="pd-video-card" onClick={() => setOpen(true)}>
        {poster && <img {...largePhoto(poster)} alt="" loading="lazy" decoding="async" />}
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
