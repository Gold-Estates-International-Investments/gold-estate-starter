/**
 * Thin server-function wrapper for the Gold Estates "Let's talk" lead form.
 *
 * Runtime helpers live in ./lead.server.ts (server-only). This file holds only
 * imports, erased types, and the createServerFn declaration so the server-fn
 * splitter never drops a sibling the handler depends on.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { guardSubmission, recordBlock } from "./bot-guard.server";
import { acceptLead } from "./leads.server";

const leadSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  phone: z.string().max(50).optional().default(""),
  interest: z.enum(["es", "ae", "both"]),
  message: z.string().max(5000).optional().default(""),
  language: z.string().max(20),
  /** Honeypot field: always empty for real visitors. */
  website: z.string().max(500).optional().default(""),
  /** Cloudflare Turnstile token from the form. */
  token: z.string().max(4096).optional(),
  /** Milliseconds between opening the form and sending it. */
  elapsed: z.number().min(0).max(864e5).optional(),
  /** Which form ("contact", "viewing"), for the rate limit. */
  form: z.string().max(40).optional().default("contact"),
});

export const sendLead = createServerFn({ method: "POST" })
  .validator((data) => leadSchema.parse(data))
  .handler(async ({ data }) => {
    const { website, token, elapsed, form, ...lead } = data;
    // A filled honeypot means a bot: pretend it worked, but never touch the CRM.
    if (website) {
      await recordBlock(form, "honeypot");
      return { ok: true };
    }
    const guard = await guardSubmission({
      form,
      token,
      elapsedMs: elapsed,
      text: `${lead.name} ${lead.message}`,
    });
    if (!guard.ok) return guard.silent ? { ok: true } : { ok: false, error: guard.reason };
    // Stored first, then sent to HighLevel: a CRM hiccup never loses the lead.
    return acceptLead(lead, form, guard.verified);
  });
