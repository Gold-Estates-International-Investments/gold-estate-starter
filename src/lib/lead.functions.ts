/**
 * Thin server-function wrapper for the Gold Estates "Let's talk" lead form.
 *
 * Runtime helpers live in ./lead.server.ts (server-only). This file holds only
 * imports, erased types, and the createServerFn declaration so the server-fn
 * splitter never drops a sibling the handler depends on.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { submitLead } from "./lead.server";

const leadSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  phone: z.string().max(50).optional().default(""),
  interest: z.enum(["es", "ae", "both"]),
  message: z.string().max(5000).optional().default(""),
  language: z.string().max(20),
});

export const sendLead = createServerFn({ method: "POST" })
  .validator((data) => leadSchema.parse(data))
  .handler(async ({ data }) => {
    return submitLead(data);
  });
