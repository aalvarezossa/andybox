import type { ChatEvent, ChatInput, ChatResult } from "./chat.schema";

/** Envía la pregunta y avisa con `onText` cada vez que llega más texto de la respuesta. */
export async function preguntar(input: ChatInput, onText: (text: string) => void): Promise<ChatResult> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok || !res.body) throw new Error(`chat ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ChatResult | undefined;

  const leer = (line: string) => {
    if (!line.trim()) return;
    const ev = JSON.parse(line) as ChatEvent;
    if (ev.t === "text") onText(ev.text);
    else result = ev.result;
  };

  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(leer);
    if (done) break;
  }
  leer(buffer);

  if (!result) throw new Error("chat: respuesta incompleta");
  return result;
}
