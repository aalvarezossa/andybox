import { createFileRoute } from "@tanstack/react-router";

import { chatInput } from "@/lib/chat.schema";

// Pública a propósito: el chat funciona sin iniciar sesión.
// Devuelve una línea JSON por evento para que la respuesta se vea mientras se escribe.
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = chatInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Pregunta no válida", { status: 400 });

        const { answerEvents } = await import("@/lib/chat.server");
        const events = answerEvents(parsed.data.question, parsed.data.history);
        const encoder = new TextEncoder();

        const body = new ReadableStream<Uint8Array>({
          async pull(controller) {
            const next = await events.next();
            if (next.done) controller.close();
            else controller.enqueue(encoder.encode(JSON.stringify(next.value) + "\n"));
          },
          async cancel() {
            await events.return(undefined);
          },
        });

        return new Response(body, {
          headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-store, no-transform",
            "X-Accel-Buffering": "no",
          },
        });
      },
    },
  },
});
