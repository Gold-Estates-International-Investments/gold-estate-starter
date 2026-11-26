/**
 * The video of a home (PMS field "Video-URL"): YouTube, Vimeo, a Google Drive file shared with
 * "anyone with the link", or a direct .mp4. The player only loads when it scrolls into view.
 */
export function videoEmbed(url: string): { kind: "iframe" | "file"; src: string } | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return yt(u.pathname.slice(1));
  if (host.endsWith("youtube.com")) {
    const id =
      u.searchParams.get("v") ?? u.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
    return yt(id);
  }
  if (host.endsWith("vimeo.com")) {
    const id = u.pathname.match(/(\d{6,})/)?.[1];
    return id ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}?dnt=1` } : null;
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? u.searchParams.get("id");
    return id && /^[\w-]+$/.test(id)
      ? { kind: "iframe", src: `https://drive.google.com/file/d/${id}/preview` }
      : null;
  }
  if (u.protocol === "https:" && /\.(mp4|webm)$/i.test(u.pathname))
    return { kind: "file", src: u.href };
  return null;
}

function yt(id: string | null | undefined) {
  return id && /^[\w-]{6,20}$/.test(id)
    ? ({ kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0` } as const)
    : null;
}

export function PropertyVideo({ url, title }: { url: string | undefined; title: string }) {
  const v = url ? videoEmbed(url) : null;
  if (!v) return null;
  return (
    <section className="pd-video" aria-label={title}>
      {v.kind === "iframe" ? (
        <iframe
          src={v.src}
          title={title}
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <video src={v.src} controls preload="none" playsInline title={title} />
      )}
    </section>
  );
}
