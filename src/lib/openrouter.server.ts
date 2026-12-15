import { z } from "zod";

// Configuración anterior, conservada para una recuperación manual cuando vuelva a estar disponible.
export const ERNIE_MODEL = "baidu/ernie-5.5-flash-preview:free";
// Muse Ember: sus proveedores gratuitos devolvían 429 por límite compartido (dic. 2026).
export const MUSE_EMBER_MODEL = "meta/muse-ember-1.1:free";
export const OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const URL_CHAT = "https://openrouter.ai/api/v1/chat/completions";

const endpointsSchema = z.object({
  data: z.object({
    id: z.literal(OPENROUTER_MODEL),
    endpoints: z.array(
      z.object({
        model_id: z.literal(OPENROUTER_MODEL),
        tag: z.string().min(1),
        pricing: z.object({ prompt: z.string().min(1), completion: z.string().min(1) }),
      }),
    ),
  }),
});

/** Comprobar precios antes de cada generación; ante datos ausentes o no verificables, no generar. */
export async function proveedoresGratuitos(): Promise<string[]> {
  try {
    const response = await fetch(
      `https://openrouter.ai/api/v1/models/${OPENROUTER_MODEL}/endpoints`,
      {
        cache: "no-store",
        redirect: "manual",
      },
    );
    if (!response.ok) throw new OpenRouterError(response.status);
    const catalog = endpointsSchema.parse(await response.json());
    const tags = catalog.data.endpoints
      .filter(({ pricing }) => Number(pricing.prompt) === 0 && Number(pricing.completion) === 0)
      .map(({ tag }) => tag);
    if (!tags.length) throw new OpenRouterError(412);
    return [...new Set(tags)];
  } catch (error) {
    if (error instanceof OpenRouterError) throw error;
    throw new OpenRouterError(412);
  }
}

export type RouterMessage = { role: "system" | "user" | "assistant"; content: string };

export class OpenRouterError extends Error {
  constructor(public readonly status: number) {
    super("OpenRouter no pudo completar la respuesta");
    this.name = "OpenRouterError";
  }
}

const chunkSchema = z
  .object({
    error: z
      .object({ code: z.union([z.number(), z.string()]).optional() })
      .passthrough()
      .optional(),
    choices: z
      .array(
        z
          .object({
            delta: z.object({ content: z.string().nullable().optional() }).passthrough().optional(),
            finish_reason: z.string().nullable().optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

/** Solo servidor. Sin reintentos, modelos alternativos ni herramientas de pago. */
export async function* redactarOpenRouter(messages: RouterMessage[]): AsyncGenerator<string> {
  const key = process.env["OPENROUTER_API_KEY"];
  if (!key) throw new OpenRouterError(401);
  const only = await proveedoresGratuitos();

  let response: Response;
  try {
    response = await fetch(URL_CHAT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages,
        stream: true,
        // Incluso si cambia el enrutamiento del servicio, no admitir proveedores de pago.
        provider: { only, allow_fallbacks: false, max_price: { prompt: 0, completion: 0 } },
      }),
      redirect: "manual",
    });
  } catch {
    throw new OpenRouterError(0);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new OpenRouterError(response.status);
  }
  if (!response.body) throw new OpenRouterError(502);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  let ended = false;
  const readFrame = (frame: string): string[] => {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return [];
    if (data.trim() === "[DONE]") {
      ended = true;
      return [];
    }
    const chunk = chunkSchema.parse(JSON.parse(data));
    if (chunk.error) {
      const status = Number(chunk.error.code);
      throw new OpenRouterError(Number.isFinite(status) && status > 0 ? status : 502);
    }
    const parts: string[] = [];
    for (const choice of chunk.choices ?? []) {
      if (choice.finish_reason && choice.finish_reason !== "stop") throw new OpenRouterError(422);
      if (choice.finish_reason === "stop") finished = true;
      if (choice.delta?.content) parts.push(choice.delta.content);
    }
    return parts;
  };

  try {
    while (!ended) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      // SSE permite CRLF y fragmentos que cortan un carácter o un delimitador.
      let match = /\r?\n\r?\n/.exec(buffer);
      while (match) {
        const frame = buffer.slice(0, match.index).replace(/\r\n/g, "\n");
        buffer = buffer.slice(match.index + match[0].length);
        for (const part of readFrame(frame)) yield part;
        if (ended) break;
        match = /\r?\n\r?\n/.exec(buffer);
      }
      if (done) {
        if (buffer.trim() && !ended)
          for (const part of readFrame(buffer.replace(/\r\n/g, "\n"))) yield part;
        break;
      }
    }
    if (!finished) throw new OpenRouterError(502);
  } catch (error) {
    if (error instanceof OpenRouterError) throw error;
    throw new OpenRouterError(502);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function errorOpenRouter(error: unknown): string {
  const status = error instanceof OpenRouterError ? error.status : 0;
  if (status === 401 || status === 403)
    return "OpenRouter no pudo autenticar la conexión. Revisa la clave configurada en los secretos del proyecto.";
  if (status === 429)
    return "Se alcanzó el límite de solicitudes de OpenRouter. Espera unos minutos y vuelve a intentarlo.";
  if (status === 400)
    return "OpenRouter rechazó la configuración de la solicitud. No se utilizó otro modelo; revisa la integración.";
  if ([404, 408, 503].includes(status))
    return "El modelo gratuito no está disponible en OpenRouter en este momento. No se utilizó otro modelo.";
  if (status === 412)
    return "No pudimos verificar proveedores con precios de entrada y salida cero para el modelo gratuito. No se envió una solicitud de generación.";
  if (status === 402)
    return "OpenRouter rechazó la solicitud por sus condiciones de saldo o uso. No se utilizó ningún modelo de pago.";
  if (status === 422)
    return "El modelo no pudo completar una respuesta suficiente. Prueba a reformular la pregunta.";
  return "No pudimos completar la conexión con OpenRouter. Tu pregunta no se perdió; puedes reintentar.";
}
