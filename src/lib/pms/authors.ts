/**
 * Who signs an article or guide. A new concept gets a suggested author from its topic; the
 * editor confirms or changes it when approving (PMS → Blog), and approving without an author
 * is not possible: a text goes online under the name of a team member who read it.
 */
export const TOPIC_AUTHOR: Record<string, string> = {
  dubai: "pieter-moyson",
  invest: "vanessa-aerens",
  buying: "nicolas-devriendt",
  regions: "nicolas-devriendt",
  living: "sylvia-vandenberghe",
  events: "bruno-van-den-driessche",
  news: "bruno-van-den-driessche",
};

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

/** Id of the suggested author for a topic, or null (no such author in the database). */
export async function suggestedAuthorId(db: unknown, topic: string): Promise<number | null> {
  const slug = TOPIC_AUTHOR[topic] ?? "nicolas-devriendt";
  try {
    const r = await (db as AuthorDb).from("blog_authors").select("id").eq("slug", slug).limit(1);
    return ((r.data?.[0] as { id: number } | undefined)?.id ?? null) || null;
  } catch {
    return null;
  }
}
