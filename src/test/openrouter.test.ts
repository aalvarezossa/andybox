// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  errorOpenRouter,
  ERNIE_MODEL,
  OpenRouterError,
  redactarOpenRouter,
} from "@/lib/openrouter.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function sse(frames: string[], width = 7) {
  const bytes = new TextEncoder().encode(frames.join(""));
  return new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += width) c.enqueue(bytes.slice(i, i + width));
        c.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

const freeEndpoints = () =>
  new Response(
    JSON.stringify({
      data: {
        id: "nvidia/nemotron-3.5-super-vl:free",
        endpoints: [
          {
            model_id: "nvidia/nemotron-3.5-super-vl:free",
            tag: "meta",
            pricing: { prompt: "0", completion: "0" },
          },
        ],
      },
    }),
  );
const routerFetch = (response: Response) =>
  vi.fn().mockResolvedValueOnce(freeEndpoints()).mockResolvedValue(response);

const frame = (content: string, finish: string | null = null) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish }] })}\r\n\r\n`;
async function collect() {
  const parts: string[] = [];
  for await (const part of redactarOpenRouter([{ role: "user", content: "Hola" }]))
    parts.push(part);
  return parts;
}

describe("API oficial de OpenRouter", () => {
  it("conserva ERNIE para recuperación manual sin seleccionarlo", () => {
    expect(ERNIE_MODEL).toBe("baidu/ernie-5.5-flash-preview:free");
  });
  it.each([
    { prompt: "0.001", completion: "0" },
    { prompt: "0", completion: "0.001" },
    { prompt: "", completion: "0" },
    { prompt: "0", completion: undefined },
  ])("bloquea generación si no se verifican ambos precios cero: %j", async (pricing) => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: "nvidia/nemotron-3.5-super-vl:free",
            endpoints: [{ model_id: "nvidia/nemotron-3.5-super-vl:free", tag: "meta", pricing }],
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", request);
    await expect(collect()).rejects.toMatchObject({ status: 412 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("excluye proveedores pagos de la lista permitida", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    const request = routerFetch(sse([frame("Sí", "stop"), "data: [DONE]\n\n"]));
    request
      .mockReset()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "nvidia/nemotron-3.5-super-vl:free",
              endpoints: [
                {
                  model_id: "nvidia/nemotron-3.5-super-vl:free",
                  tag: "gratis",
                  pricing: { prompt: "0", completion: "0" },
                },
                {
                  model_id: "nvidia/nemotron-3.5-super-vl:free",
                  tag: "pago",
                  pricing: { prompt: "1", completion: "1" },
                },
              ],
            },
          }),
        ),
      )
      .mockResolvedValue(sse([frame("Sí", "stop"), "data: [DONE]\n\n"]));
    vi.stubGlobal("fetch", request);
    await collect();
    const init = request.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body)).provider.only).toEqual(["gratis"]);
  });
  it("envía exclusivamente el identificador gratuito configurado, sin alternativas y con precios máximos cero", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    const request = routerFetch(sse([frame("Sí", "stop"), "data: [DONE]\n\n"]));
    vi.stubGlobal("fetch", request);
    await collect();
    expect(request).toHaveBeenCalledTimes(2);
    const call = request.mock.calls[1];
    if (!call) throw new Error("No se recibió la solicitud");
    expect(call[0]).toBe("https://openrouter.ai/api/v1/chat/completions");
    const init = call[1] as RequestInit;
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("nvidia/nemotron-3.5-super-vl:free");
    expect(body.models).toBeUndefined();
    expect(body.provider).toEqual({
      only: ["meta"],
      allow_fallbacks: false,
      max_price: { prompt: 0, completion: 0 },
    });
    expect(body.plugins).toBeUndefined();
    expect(body.tools).toBeUndefined();
    expect(body.stream).toBe(true);
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer clave-ficticia-de-prueba");
    expect(init.body).not.toContain("clave-ficticia-de-prueba");
  });

  it("lee progresivamente SSE fragmentado y conserva UTF-8", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    vi.stubGlobal(
      "fetch",
      routerFetch(
        sse([": keepalive\n\n", frame("Bogotá "), frame("sí", "stop"), "data: [DONE]\n\n"], 1),
      ),
    );
    expect(await collect()).toEqual(["Bogotá ", "sí"]);
  });

  it.each([401, 403, 429, 404, 503, 402])(
    "maneja HTTP %i sin reintentos ni fallback",
    async (status) => {
      vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
      const request = routerFetch(new Response("Error externo no visible", { status }));
      vi.stubGlobal("fetch", request);
      await expect(collect()).rejects.toMatchObject({ status });
      expect(request).toHaveBeenCalledTimes(2);
    },
  );

  it("no llama a OpenRouter si falta la clave del servidor", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(collect()).rejects.toMatchObject({ status: 401 });
    expect(request).not.toHaveBeenCalled();
  });

  it("no acepta una transmisión cortada ni un error después de empezar", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    vi.stubGlobal("fetch", routerFetch(sse([frame("Una parte")])));
    await expect(collect()).rejects.toMatchObject({ status: 502 });
    vi.stubGlobal(
      "fetch",
      routerFetch(sse([frame("Una parte"), 'data: {"error":{"code":429}}\n\n'])),
    );
    await expect(collect()).rejects.toMatchObject({ status: 429 });
  });

  it("rechaza una respuesta truncada por longitud", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    vi.stubGlobal("fetch", routerFetch(sse([frame("Texto", "length")])));
    await expect(collect()).rejects.toMatchObject({ status: 422 });
  });

  it("maneja un fallo de conexión sin filtrar su contenido", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(freeEndpoints())
        .mockRejectedValue(new Error("detalle-externo")),
    );
    await expect(collect()).rejects.toMatchObject({ status: 0 });
    expect(errorOpenRouter(new OpenRouterError(0))).not.toContain("detalle-externo");
  });
});
