import { createFileRoute } from "@tanstack/react-router";
import { privacyHead, PrivacyView } from "@/components/legal/privacy-page";

/** Privacy and cookie policy in English (other languages via $lang/$listings). */
export const Route = createFileRoute("/privacy")({
  head: () => privacyHead("en"),
  component: PrivacyView,
});
