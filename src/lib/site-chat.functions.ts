/** The visitor's side of the chat on the Pure Sea page (see site-chat.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "./pure-sea-assistant";
import { answerChat } from "./site-chat.server";

const schema = z.object({
  messages: z
    .array(
      z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(1200) }),
    )
    .min(1)
    .max(CHAT_MAX_TURNS * 2 + 1)
    .refine((m) => m.at(-1)?.role === "user" && (m.at(-1)?.text.length ?? 0) <= CHAT_MAX_CHARS),
  lang: z.enum(["nl", "en"]),
  style: z.enum(["pioneer", "driver", "harmonizer", "analyst"]).optional(),
  token: z.string().max(4096).optional(),
  pass: z.string().max(200).optional(),
});

export const askAssistant = createServerFn({ method: "POST" })
  .validator((data) => schema.parse(data))
  .handler(({ data }) => answerChat(data));
