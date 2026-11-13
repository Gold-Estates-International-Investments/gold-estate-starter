/** Server functions for the projects pages (runtime helpers in ./projects.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { siteProject, siteProjects } from "./projects.server";

const locale = z.enum(["nl", "nl-be", "en", "fr", "es", "pl", "de"]);

export const getProjects = createServerFn({ method: "GET" })
  .validator((data: { locale: string }) => z.object({ locale }).parse(data))
  .handler(({ data }) => siteProjects(data.locale));

export const getProject = createServerFn({ method: "GET" })
  .validator((data: { slug: string; locale: string }) =>
    z.object({ slug: z.string().min(1).max(200), locale }).parse(data),
  )
  .handler(({ data }) => siteProject(data.slug, data.locale));
