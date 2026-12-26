/**
 * Partner conversations (db/pms/108): who answered, which answer is ready as a draft, which
 * follow-up went out, and where our link is online. Called by scripts/outreach through
 * POST /api/pms/import. It has its own file and request schema because AI Studio's editor cannot
 * write files past about 800 lines, and import.server.ts is far over that.
 */
import { z } from "zod";
import { admin, fail, isStopped, stopped } from "./partners.server";

export const partnerRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("outreach_bounced"),
    emails: z.array(z.string().max(200)).max(500),
  }),
  z.object({ action: z.literal("outreach_conversations") }),
  z.object({
    action: z.literal("outreach_conversation_save"),
    seen: z
      .array(
        z.object({
          id: z.number().int(),
          replyFrom: z.string().max(200),
          repliedAt: z.string().datetime(),
          answeredAt: z.string().datetime().nullable(),
        }),
      )
      .max(500)
      .optional(),
    drafts: z
      .array(
        z.object({
          id: z.number().int(),
          step: z.enum(["answer", "followup"]),
          kind: z.enum(["ja", "vraag", "later", "neen", "overig"]).optional(),
          summary: z.string().max(600).optional(),
          todo: z.string().max(600).optional(),
          followups: z.number().int().min(0).max(3),
          sent: z.boolean(),
        }),
      )
      .max(100)
      .optional(),
    links: z
      .array(z.object({ id: z.number().int(), linkUrl: z.string().url().max(500) }))
      .max(100)
      .optional(),
  }),
  z.object({
    action: z.literal("outreach_conversation_notice"),
    ids: z.array(z.number().int()).max(500),
    failed: z.number().int().min(0),
  }),
]);

export const PARTNER_ACTIONS: ReadonlySet<string> = new Set(
  partnerRequestSchema.options.map((o) => o.shape.action.value),
);

export async function handlePartnerRequest(
  req: z.infer<typeof partnerRequestSchema>,
): Promise<unknown> {
  switch (req.action) {
    case "outreach_bounced":
      return outreachBounced(req.emails);
    case "outreach_conversations":
      return outreachConversations();
    case "outreach_conversation_save":
      return conversationSave(req);
    case "outreach_conversation_notice":
      return conversationNotice(req.ids, req.failed);
  }
}

/** Addresses that do not exist: never mailed again. */
export async function outreachBounced(emails: string[]) {
  const db = await admin();
  for (const e of [...new Set(emails.map((x) => x.toLowerCase()))]) {
    const s = await db.from("outreach_stop").upsert({ value: e, reason: "bounce" });
    if (s.error) fail(s.error.message);
    const u = await db
      .from("link_prospects")
      .update({ outreach_error: "bounce", status: "afgewezen" })
      .eq("email", e)
      .is("replied_at", null);
    if (u.error) fail(u.error.message);
  }
  return { bounced: emails.length };
}

/** Every place we mailed that is still open or answered: the script matches the mailbox to it. */
export async function outreachConversations() {
  const db = await admin();
  const prospects: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await db
      .from("link_prospects")
      .select(
        "id, name, url, email, kind, place_type, page_town, page_slug, page_token, page_status, mailed_at, replied_at, reply_from, reply_kind, answered_at, draft_at, followups, link_url, link_ok",
      )
      .not("mailed_at", "is", null)
      .in("status", ["gemaild", "geantwoord", "online"])
      .order("id")
      .range(from, from + 999);
    if (r.error) fail(r.error.message);
    prospects.push(...(r.data ?? []));
    if ((r.data ?? []).length < 1000) break;
  }
  // On the stop list: answers are still seen, but no automatic follow-up goes out.
  const stop = await stopped(db);
  return {
    prospects: (prospects as Array<{ email: string | null; reply_from: string | null }>).map(
      (p) => ({
        ...p,
        stopped: [p.email, p.reply_from].some((e) => !!e && isStopped(stop, e)),
      }),
    ),
  };
}

interface ConversationSave {
  seen?:
    | Array<{ id: number; replyFrom: string; repliedAt: string; answeredAt: string | null }>
    | undefined;
  drafts?:
    | Array<{
        id: number;
        step: "answer" | "followup";
        kind?: "ja" | "vraag" | "later" | "neen" | "overig" | undefined;
        summary?: string | undefined;
        todo?: string | undefined;
        followups: number;
        /** An automatic follow-up that was sent. */
        sent: boolean;
      }>
    | undefined;
  links?: Array<{ id: number; linkUrl: string }> | undefined;
}

/** What the script found (answers), put ready (drafts) or saw on their site (our link). */
export async function conversationSave(x: ConversationSave) {
  const db = await admin();
  const now = new Date().toISOString();
  const save = async (id: number, patch: Record<string, unknown>) => {
    const u = await db
      .from("link_prospects")
      .update({ ...patch, updated_at: now })
      .eq("id", id);
    if (u.error) fail(u.error.message);
  };
  for (const s of x.seen ?? []) {
    await save(s.id, {
      reply_from: s.replyFrom.toLowerCase(),
      replied_at: s.repliedAt,
      answered_at: s.answeredAt,
    });
    // "Afgewezen" and "online" stay as they are.
    const u = await db
      .from("link_prospects")
      .update({ status: "geantwoord" })
      .eq("id", s.id)
      .eq("status", "gemaild");
    if (u.error) fail(u.error.message);
  }
  for (const d of x.drafts ?? [])
    await save(d.id, {
      followups: d.followups,
      reply_kind: d.kind ?? "overig",
      reply_summary: d.summary ?? null,
      reply_todo: d.todo || null,
      ...(d.step === "answer" ? { draft_at: now } : {}),
      // The next follow-up counts from this one.
      ...(d.sent ? { answered_at: now } : {}),
    });
  for (const l of x.links ?? [])
    await save(l.id, {
      status: "online",
      link_url: l.linkUrl,
      link_ok: true,
      link_checked_at: now,
    });
  return { saved: (x.seen ?? []).length + (x.drafts ?? []).length + (x.links ?? []).length };
}

const KIND_NL: Record<string, string> = {
  ja: "wil meedoen",
  vraag: "heeft een vraag",
  later: "nu niet, later misschien",
  neen: "wil niet",
  overig: "antwoordde",
};

/** One WhatsApp message to Bruno: which drafts are ready in Gmail and which links are online. */
export async function conversationNotice(ids: number[], failed: number) {
  if (!ids.length && !failed) return { notified: false };
  const db = await admin();
  const r = await db
    .from("link_prospects")
    .select("name, page_town, status, reply_kind, reply_summary, reply_todo, followups")
    .in("id", ids);
  if (r.error) fail(r.error.message);
  const rows = (r.data ?? []) as Array<{
    name: string;
    page_town: string | null;
    status: string;
    reply_kind: string | null;
    reply_summary: string | null;
    reply_todo: string | null;
    followups: number;
  }>;
  const lines = rows.map((x) => {
    if (x.status === "online") return `${x.name}: onze link staat online.`;
    if (x.followups > 0) return `${x.name}: opvolging ${x.followups} van 3 is verstuurd.`;
    return `${x.name} ${KIND_NL[x.reply_kind ?? "overig"]}. ${x.reply_todo ? `Te doen: ${x.reply_todo}` : ""}`.trim();
  });
  if (failed)
    lines.push(
      `${failed} antwoord${failed === 1 ? "" : "en"} zonder concept: kijk zelf in je mailbox.`,
    );
  const { notify } = await import("./notify.server");
  await notify(
    "nieuws van je partners",
    `${lines.join("\n")}\nAntwoorden staan klaar in Gmail (bruno@gold-estates.be) bij Concepten: die verstuur je zelf.`,
  );
  return { notified: true };
}

/** Last month's results in one line, for the report on the 1st. */
export async function partnerMonthLine(now = new Date()): Promise<string> {
  const { byMonth, monthLine, monthOf } = await import("./partner-stats");
  const db = await admin();
  const since = new Date(now.getTime() - 40 * 86400e3).toISOString();
  const r = await db
    .from("link_prospects")
    .select("kind, place_type, mailed_at, replied_at, reply_kind, link_found_at")
    .or(`mailed_at.gte.${since},replied_at.gte.${since},link_found_at.gte.${since}`)
    .limit(1000);
  if (r.error) fail(r.error.message);
  const last = new Date(now.getTime() - 5 * 86400e3);
  const key = monthOf(last.toISOString());
  const name = last.toLocaleDateString("nl-BE", { timeZone: "Europe/Brussels", month: "long" });
  return monthLine(
    byMonth((r.data ?? []) as Parameters<typeof byMonth>[0]).find((c) => c.key === key),
    name,
  );
}
