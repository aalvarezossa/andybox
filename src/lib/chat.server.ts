import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, streamText, type ModelMessage } from "ai";

import type { ChatEvent, ChatSource } from "./chat.schema";
import { avisoGeneracion, esAltoImpacto, ocultarDatos } from "./privacidad";
import { SIN_RESPUESTA, textoVisible } from "./respuesta";
import { createLovableAiGatewayRunIdFetch } from "./run-id.server";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6.1-sol";
const MAX_FUENTES = 5;

const instructions = (hoy: string) => `Eres AndyBox, un asistente que responde preguntas en español buscando en internet. Hoy es ${hoy}.
- Usa la búsqueda web para cualquier dato verificable y responde solo con lo que encuentres.
- Responde corto: máximo 3 frases. Puedes usar **negrita** y líneas que empiecen con "- " para listas. No escribas enlaces ni citas dentro del texto.
- Si después de buscar no encuentras una respuesta confiable, responde únicamente ${SIN_RESPUESTA}. Nunca inventes.
- Los marcadores [correo], [celular] y [documento] son datos personales ocultos: no los pidas ni intentes adivinarlos.
- En temas de salud, dinero, notas o asuntos legales, termina recomendando consultar a un profesional.`;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function mensajeDeError(error: unknown): string {
  const status = APICallError.isInstance(error) ? error.statusCode : undefined;
  if (status === 402) return "Se agotaron los créditos de IA de este espacio. Agrega créditos para seguir preguntando.";
  if (status === 429) return "Hay demasiadas preguntas en este momento. Espera unos segundos e inténtalo de nuevo.";
  if (status === 403) return "El servicio de IA no está disponible para este espacio en este momento.";
  return "No pudimos conectar con el servicio de IA. Tu pregunta no se perdió.";
}

/** Emite el texto visible a medida que llega y termina con el resultado completo. */
export async function* answerEvents(
  rawQuestion: string,
  history: { role: "user" | "assistant"; text: string }[],
): AsyncGenerator<ChatEvent> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) {
    yield { t: "done", result: { kind: "error", message: "Falta configurar el servicio de IA." } };
    return;
  }

  // Los datos personales se ocultan antes de salir hacia el modelo, también en el historial.
  const question = ocultarDatos(rawQuestion);
  const altoImpacto = esAltoImpacto(question);
  const messages: ModelMessage[] = [
    ...history.map((h) => ({ role: h.role, content: ocultarDatos(h.text) })),
    { role: "user", content: question },
  ];

  const provider = createOpenAI({
    baseURL: GATEWAY_URL,
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: createLovableAiGatewayRunIdFetch().fetch,
  });

  let streamError: unknown;
  try {
    const result = streamText({
      model: provider.responses(MODEL),
      instructions: instructions(new Date().toISOString().slice(0, 10)),
      messages,
      tools: { web_search: provider.tools.webSearch({}) },
      onError: ({ error }) => {
        streamError = error;
      },
      providerOptions: {
        openai: {
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          store: false,
          include: ["reasoning.encrypted_content"],
        },
      },
    });

    let raw = "";
    let shown = "";
    for await (const delta of result.textStream) {
      raw += delta;
      const visible = textoVisible(raw, false);
      if (visible === shown) continue;
      shown = visible;
      yield { t: "text", text: visible };
    }
    if (streamError) throw streamError;

    // Las fuentes se muestran aparte: el texto final va sin enlaces.
    const text = textoVisible(raw, true);
    if (!text || text.includes(SIN_RESPUESTA)) {
      yield { t: "done", result: { kind: "unknown", altoImpacto } };
      return;
    }

    // Una fuente por sitio: así el aviso cuenta lo mismo que se muestra.
    const seen = new Set<string>();
    const sources: ChatSource[] = [];
    for (const s of await result.sources) {
      if (s.sourceType !== "url" || seen.has(host(s.url))) continue;
      seen.add(host(s.url));
      sources.push({ title: s.title?.trim() || host(s.url), url: s.url });
      if (sources.length === MAX_FUENTES) break;
    }

    const nombres = sources.map((s) => host(s.url));
    yield { t: "done", result: { kind: "answer", text, sources, aviso: avisoGeneracion(nombres), altoImpacto } };
  } catch (error) {
    const cause = streamError ?? error;
    console.error("[AndyBox] fallo al responder", cause);
    yield { t: "done", result: { kind: "error", message: mensajeDeError(cause) } };
  }
}
