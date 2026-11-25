import { createFileRoute } from "@tanstack/react-router";
import { legalHead, LegalView } from "@/components/legal/legal-page";

/** Legal information in English (other languages: /nl/wettelijke-informatie, … via $lang/$listings). */
export const Route = createFileRoute("/legal-information")({
  head: () => legalHead("en"),
  component: LegalView,
});
