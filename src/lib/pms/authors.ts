/**
 * Who signs an article or guide (Bruno, 7 Dec.): Bruno De Troch by default, and in turn
 *   - Bruno Van Den Driessche for money: financing, mortgages, taxes, costs, yield, investing;
 *   - Vanessa Aerens for the agency side: legal steps, contracts, notary, NIE, licences;
 *   - Nicolas Devriendt for sales and homes: new builds, projects, resale, buying a home.
 * Decided on the title (any language), not on the blog topic: a travel story about Tenerife
 * stays with Bruno De Troch.
 * Market barometers keep their market lead: Vanessa for Dubai, Nicolas for Spain.
 * A new concept gets this suggestion; the editor confirms or changes it when approving
 * (PMS → Blog), and approving without an author is not possible.
 * The same rules assign the existing texts once: db/pms/088_assign_authors.sql.
 */
export const DEFAULT_AUTHOR = "bruno-de-troch";

const FINANCE =
  /hypothe|mortgage|hipotec|financ|belasting|\btax|impuest|steuer|podat|kosten|\bcosts?\b|frais|costes|rendement|yield|rentab|invest|inversi|budget|\bprijzen\b|\bprices\b|\broi\b|erfbelasting|successie|fiscal/i;
const AGENCY =
  /notari|notary|contract|koopakte|compromis|\bnie\b|juridi|\blegal|wetgeving|\blaw\b|licen|vergunning|eigendomsakte|title deed|kadast|registr|makelaar|golden visa|residency|verblijfsvergunning|due diligence/i;
const SALES =
  /nieuwbouw|new[ -]?build|obra nueva|nueva construcci|neubau|nowe budown|project|proyecto|villa|appartement|apartment|apartamento|penthouse|kopen|\bbuy|comprar|kaufen|acheter|kupi|stap[ -]voor[ -]stap|step[ -]by[ -]step|paso a paso|off[ -]?plan|oplevering|handover|bezichtig|viewing|herverkoop|resale|reventa/i;

/** Author slug for a text: barometers by market, else by subject in the title, else the default. */
export function suggestedAuthorSlug(_topic: string, title = ""): string {
  const t = title.toLowerCase();
  if (/barometer|barometr|baromètre|barómetro/.test(t))
    return /dubai|dubaï|dubái|dubaj/.test(t) ? "vanessa-aerens" : "nicolas-devriendt";
  if (FINANCE.test(t)) return "bruno-van-den-driessche";
  if (AGENCY.test(t)) return "vanessa-aerens";
  if (SALES.test(t)) return "nicolas-devriendt";
  return DEFAULT_AUTHOR;
}

interface AuthorDb {
  from(table: "blog_authors"): {
    select(cols: string): {
      eq(
        col: string,
        val: string,
      ): {
        limit(n: number): PromiseLike<{ data: unknown[] | null; error: unknown }>;
      };
    };
  };
}

/** Id of the suggested author, or null (no such author in the database). */
export async function suggestedAuthorId(
  db: unknown,
  topic: string,
  title = "",
): Promise<number | null> {
  const slug = suggestedAuthorSlug(topic, title);
  try {
    const r = await (db as AuthorDb).from("blog_authors").select("id").eq("slug", slug).limit(1);
    return ((r.data?.[0] as { id: number } | undefined)?.id ?? null) || null;
  } catch {
    return null;
  }
}
