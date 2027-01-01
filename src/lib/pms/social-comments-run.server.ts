/**
 * The actions of the social comments (db/pms/110) for POST /api/pms/import and the PMS. In a file
 * of its own: AI Studio can't change import.server.ts any more (too large).
 */
import { z } from "zod";
import { TRACKING_IDS } from "@/lib/lead.server";
import { siteUrl } from "@/lib/site-url.server";
import { canComment, placeComments, saveComment } from "./social-comments.server";
import {
  placeReply,
  repliesToWrite,
  saveReplies,
  syncReplies,
  type ReplyAccount,
} from "./social-replies.server";
import { ghl, socialAccountRoles } from "./social.server";

const LOC = () => TRACKING_IDS.locationId;
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export const SOCIAL_ACTIONS = new Set([
  "social_comments",
  "social_comments_save",
  "social_replies_todo",
  "social_replies_save",
]);
export const socialRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("social_comments") }),
  z.object({
    action: z.literal("social_comments_save"),
    rows: z
      .array(
        z.object({
          campaign: z.string().regex(/^sp-[a-z0-9-]{4,70}$/),
          comment: z.string().min(1).max(1500),
        }),
      )
      .min(1)
      .max(40),
  }),
  z.object({ action: z.literal("social_replies_todo") }),
  z.object({
    action: z.literal("social_replies_save"),
    rows: z
      .array(z.object({ id: z.number().int().positive(), reply: z.string().max(1000) }))
      .min(1)
      .max(20),
  }),
]);

export async function handleSocialRequest(req: z.infer<typeof socialRequestSchema>) {
  switch (req.action) {
    case "social_comments":
      return hourly();
    case "social_comments_save":
      return saveComments(req.rows);
    case "social_replies_todo":
      return repliesToWrite(await admin());
    case "social_replies_save":
      return saveDrafts(req.rows);
  }
}

/** Our own first comments that are due, then new comments of others. */
async function hourly() {
  const db = await admin();
  const own = await placeComments(db, ghl, LOC());
  if (own.mode === "uit") return { ...own, found: 0, drafts: 0 };
  const accounts = (await socialAccountRoles()).flatMap((a): ReplyAccount[] =>
    a.originId && a.role !== "nooit" && !a.isExpired && canComment(a.platform, a.role)
      ? [{ platform: a.platform, originId: a.originId, name: a.name ?? "", role: a.role }]
      : [],
  );
  return { ...own, ...(await syncReplies(db, ghl, LOC(), accounts, own.mode)) };
}

/** Drafts of our own first comments, for posts that were sent to HighLevel. */
async function saveComments(rows: Array<{ campaign: string; comment: string }>) {
  const db = await admin();
  const r = await db
    .from("social_posts")
    .select("id, channel, voice, link, text, campaign")
    .eq("status", "verstuurd")
    .in(
      "campaign",
      rows.map((x) => x.campaign),
    );
  if (r.error) throw new Error(r.error.message);
  type P = Parameters<typeof saveComment>[1] & { campaign: string };
  for (const post of (r.data ?? []) as P[])
    await saveComment(db, post, rows.find((x) => x.campaign === post.campaign)?.comment);
  return { posts: r.data?.length ?? 0 };
}

/** Saves the drafted answers and mails the admins once that they wait. */
async function saveDrafts(rows: Array<{ id: number; reply: string }>) {
  const saved = await saveReplies(await admin(), rows);
  if (saved) {
    const [{ adminEmails }, { sendMail }] = await Promise.all([
      import("./alerts.server"),
      import("@/lib/mail.server"),
    ]);
    const link = `${siteUrl()}/pms-admin/seo?tab=social`;
    const line =
      saved === 1
        ? "Er is 1 nieuwe reactie onder onze socialposts."
        : `Er zijn ${saved} nieuwe reacties onder onze socialposts.`;
    const todo = "Je kunt ons antwoord plaatsen, aanpassen of overslaan.";
    for (const to of await adminEmails())
      await sendMail({
        to,
        subject:
          saved === 1 ? "Nieuwe reactie op een socialpost" : "Nieuwe reacties op socialposts",
        text: `${line} ${todo}\n\n${link}`,
        html: `<p>${line} ${todo}</p><p><a href="${link}">Bekijken in het PMS</a></p>`,
        bcc: false,
      }).catch((err: unknown) => console.error("[social replies] mail", err));
  }
  return { saved };
}

/** "Plaatsen" in the PMS. */
export async function socialReplyPlace(id: number, text: string) {
  return placeReply(await admin(), ghl, LOC(), id, text);
}
