import { z } from "zod";

export type ChatSource = { title: string; url: string };
export type ChatResult =
  | { kind: "answer"; text: string; sources: ChatSource[]; aviso: string; altoImpacto: boolean }
  | { kind: "unknown"; altoImpacto: boolean }
  | { kind: "error"; message: string };

/** Lo que el servidor va enviando: el texto visible hasta ahora y, al final, el resultado completo. */
export type ChatEvent = { t: "text"; text: string } | { t: "done"; result: ChatResult };

export const chatInput = z.object({
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) }))
    .max(10),
});
export type ChatInput = z.infer<typeof chatInput>;
