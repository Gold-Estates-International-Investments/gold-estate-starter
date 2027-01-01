/**
 * A shortlink of its own for every automatic Facebook and LinkedIn post (Bruno, 1 Jan 2027):
 * goldestat.es/zeker-kopen-plan-spanje instead of the long address with its tracking codes. The
 * target is the post's full link, so visits and leads per post (utm_campaign "sp-…", db/pms/074)
 * are counted as before. Existing codes are never changed: a code that is taken gets -2, -3, …
 * Without a shortlink (database error) the post simply keeps its long link.
 */
type Db = import("@supabase/supabase-js").SupabaseClient;

// Instagram has no clickable links and Google Business uses a button.
const CHANNELS = new Set(["facebook", "linkedin"]);
const MAX = 32;
const FILLER = new Set(
  (
    "de het een en of in op aan bij met van voor naar te tot om uit over door als dan die dat " +
    "deze dit je jij jouw uw u we wij ons onze is zijn was wat hoe waar waarom wie welke er ook"
  ).split(" "),
);

/** "Zeker kopen op plan in Spanje: eigendom, …" → "zeker-kopen-plan-spanje" */
export function socialCode(title: string, kind: string): string {
  const words = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w && !FILLER.has(w));
  const main = words(title.split(/[:?!|(–—]/)[0] ?? "");
  let code = "";
  for (const w of main.length ? main : words(title)) {
    const next = code ? `${code}-${w}` : w;
    if (next.length > MAX) break;
    code = next;
  }
  // One word could be a page of the site (/projects, /nl), and a real page wins over a shortlink.
  if (code.includes("-")) return code;
  const extra = { guide: "gids", article: "artikel", property: "woning" }[kind] ?? "aanbod";
  return code ? `${code}-${extra}` : `gold-estates-${extra}`;
}

interface Post {
  channel: string;
  kind: string;
  title: string;
  text: string;
  link: string;
  campaign?: string | undefined;
}

/** The text with the shortlink in place of the long link; id: the new shortlink, else null. */
export async function withShortLink(
  db: Db,
  post: Post,
): Promise<{ text: string; id: number | null }> {
  const keep = { text: post.text, id: null };
  if (!CHANNELS.has(post.channel) || !post.text.includes(post.link)) return keep;
  const base = socialCode(post.title, post.kind);
  for (let n = 1; n <= 50; n++) {
    const code = n === 1 ? base : `${base}-${n}`;
    const r = await db
      .from("short_links")
      .insert({
        code,
        target_url: post.link,
        title: post.title,
        channel: post.channel,
        tags: ["socialpost"],
        notes: post.campaign ?? null,
        // The target carries the post's own utm codes already.
        add_utm: false,
      })
      .select("id")
      .single();
    if (!r.error)
      return {
        text: post.text.replaceAll(post.link, `https://goldestat.es/${code}`),
        id: (r.data as { id: number }).id,
      };
    if (r.error.code !== "23505") {
      console.error("[social shortlink]", r.error.message);
      return keep;
    }
  }
  return keep;
}
