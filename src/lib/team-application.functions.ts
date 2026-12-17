/**
 * Server functions for the public application page /aanmelden/<token>
 * (src/lib/pms/team-applications.server.ts). The token in the URL is the only key.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  loadApplication,
  saveDraft,
  searchAddress,
  submitApplication,
} from "./pms/team-applications.server";

const token = z.string().max(64);

export const getTeamApplication = createServerFn({ method: "GET" })
  .validator((data) => z.object({ token }).parse(data))
  .handler(async ({ data }) => loadApplication(data.token));

export const saveTeamApplication = createServerFn({ method: "POST" })
  .validator((data) => z.object({ token, draft: z.unknown() }).parse(data))
  .handler(async ({ data }) => saveDraft(data.token, data.draft));

export const submitTeamApplication = createServerFn({ method: "POST" })
  .validator((data) => z.object({ token, draft: z.unknown(), consent: z.boolean() }).parse(data))
  .handler(async ({ data }) => submitApplication(data.token, data.draft, data.consent));

export const searchTeamAddress = createServerFn({ method: "GET" })
  .validator((data) => z.object({ token, q: z.string().max(120) }).parse(data))
  .handler(async ({ data }) => searchAddress(data.token, data.q));
