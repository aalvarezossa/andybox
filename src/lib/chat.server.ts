import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, streamText, type ModelMessage } from "ai";

import type { ChatResult, ChatSource } from "./chat.functions";
import { avisoGeneracion, esAltoImpacto, ocultarDatos } from "./privacidad";
import { createLovableAiGatewayRunIdFetch } from "./run-id.server";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6.1-sol";
const SIN_RESPUESTA = "SIN_RESPUESTA";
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

export async function answerQuestion(
  rawQuestion: string,
  history: { role: "user" | "assistant"; text: string }[],
): Promise<ChatResult> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { kind: "error", message: "Falta configurar el servicio de IA." };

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

    const raw = await result.text;
    if (streamError) throw streamError;

    // Quita enlaces que el modelo haya dejado en el texto: las fuentes se muestran aparte.
    const text = raw
      .replace(/\s*\(?\[[^\]]*\]\(https?:\/\/[^)\s]+\)\)?/g, "")
      .trim();
    if (!text || text.includes(SIN_RESPUESTA)) return { kind: "unknown", altoImpacto };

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
    return { kind: "answer", text, sources, aviso: avisoGeneracion(nombres), altoImpacto };
  } catch (error) {
    const cause = streamError ?? error;
    console.error("[AndyBox] fallo al responder", cause);
    return { kind: "error", message: mensajeDeError(cause) };
  }
}
