/**
 * Upright (Shorts) or landscape, for a home's YouTube video, asked by the server (the visitor
 * never contacts YouTube before pressing play): youtube.com/shorts/{id} stays on the Shorts
 * page for a Short and sends ordinary videos on to /watch. Kept a day per video.
 */
import { memo } from "./memo.server";
import { youtubeId } from "./youtube";

export async function videoShape(
  url: string | undefined | null,
): Promise<"portrait" | "landscape" | null> {
  const yt = youtubeId(url);
  if (!yt) return null;
  if (yt.shorts) return "portrait";
  return memo(`ytshape:${yt.id}`, 24 * 60 * 60_000, async () => {
    try {
      const res = await fetch(`https://www.youtube.com/shorts/${yt.id}`, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(2500),
      });
      if (res.status === 200) return "portrait" as const;
      if (res.status >= 300 && res.status < 400) return "landscape" as const;
      return null;
    } catch {
      return null; // unknown: the player starts landscape
    }
  });
}
