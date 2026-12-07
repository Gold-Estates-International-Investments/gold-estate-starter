import { createFileRoute } from "@tanstack/react-router";
import { teamHead, TeamView } from "@/components/team/team-page";

/** The team in English (other languages: /nl-be/team, /fr/equipe, … via $lang/$listings). */
export const Route = createFileRoute("/team")({
  head: () => teamHead("en"),
  component: TeamView,
});
