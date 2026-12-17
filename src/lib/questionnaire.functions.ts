/** Server functions for the campaign questionnaires (src/lib/questionnaire.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Q_TYPES, Q_WISHES, QUESTIONNAIRES, type QType, type QWish } from "@/data/questionnaires";

const filter = z.object({
  slug: z.enum(QUESTIONNAIRES.map((q) => q.slug) as [string, ...string[]]),
  types: z
    .array(z.enum(Object.keys(Q_TYPES) as [QType, ...QType[]]))
    .max(4)
    .optional(),
  towns: z
    .array(z.string().regex(/^[a-z0-9-]{1,40}$/))
    .max(20)
    .optional(),
  wishes: z
    .array(z.enum(Object.keys(Q_WISHES) as [QWish, ...QWish[]]))
    .max(5)
    .optional(),
  beds: z.number().int().min(1).max(6).optional(),
  budget: z
    .string()
    .regex(/^[a-z0-9-]{1,20}$/)
    .optional(),
});

export const getQuestionnaireStart = createServerFn({ method: "GET" })
  .validator((d: { slug: string }) => z.object({ slug: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const { questionnaireStart } = await import("./questionnaire.server");
    try {
      return await questionnaireStart(data.slug);
    } catch (err) {
      console.error("questionnaire start failed", err);
      return null;
    }
  });

export const countQuestionnaire = createServerFn({ method: "POST" })
  .validator((d) => filter.parse(d))
  .handler(async ({ data }) => {
    const { questionnaireCount } = await import("./questionnaire.server");
    try {
      return await questionnaireCount(data);
    } catch (err) {
      console.error("questionnaire count failed", err);
      return null;
    }
  });

export const questionnaireMatches = createServerFn({ method: "POST" })
  .validator((d) => filter.parse(d))
  .handler(async ({ data }) => {
    const { questionnaireHomes } = await import("./questionnaire.server");
    try {
      return await questionnaireHomes(data);
    } catch (err) {
      console.error("questionnaire homes failed", err);
      return [];
    }
  });

export const getCampaignPreview = createServerFn({ method: "GET" })
  .validator((d: { slug: string }) => z.object({ slug: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const { campaignPreview } = await import("./questionnaire.server");
    try {
      return await campaignPreview(data.slug);
    } catch (err) {
      console.error("campaign preview failed", err);
      return null;
    }
  });

/** Who GOAT assigned the visitor's own lead to (token from sendLead), for the results page. */
export const getMyAdviser = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => z.object({ token: z.string().max(80) }).parse(d))
  .handler(async ({ data }) => {
    const { adviserFor } = await import("./adviser.server");
    try {
      return await adviserFor(data.token);
    } catch (err) {
      console.error("adviser lookup failed", String(err).slice(0, 160));
      return { status: "pending" as const };
    }
  });
