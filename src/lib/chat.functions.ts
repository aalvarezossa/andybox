import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type ChatSource = { title: string; url: string };
export type ChatResult =
  | { kind: "answer"; text: string; sources: ChatSource[]; aviso: string; altoImpacto: boolean }
  | { kind: "unknown"; altoImpacto: boolean }
  | { kind: "error"; message: string };

const input = z.object({
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) }))
    .max(10),
});

// Pública a propósito: el chat funciona sin iniciar sesión.
export const askAndyBox = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof input>) => input.parse(data))
  .handler(async ({ data }): Promise<ChatResult> => {
    const { answerQuestion } = await import("./chat.server");
    return answerQuestion(data.question, data.history);
  });
