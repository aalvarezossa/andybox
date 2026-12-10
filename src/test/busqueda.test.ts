// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const { gateway } = vi.hoisted(() => ({ gateway: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", async (original) => ({
  ...(await original<typeof import("@lovable.dev/ai-gateway")>()),
  streamResponse: gateway,
}));
import { buscarEvidencias } from "@/lib/busqueda.server";

afterEach(() => vi.clearAllMocks());
function output(text: string, urls: string[], searched = true) {
  return {
    type: "response.completed",
    response: {
      output: [
        ...(searched ? [{ type: "web_search_call", status: "completed" }] : []),
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text,
              annotations: urls.map((url) => ({ type: "url_citation", url, title: "Fuente" })),
            },
          ],
        },
      ],
    },
  };
}
function events(event: ReturnType<typeof output>) {
  return {
    async *[Symbol.asyncIterator]() {
      yield event;
    },
  };
}

describe("Búsqueda conservada en Lovable", () => {
  it("usa el modelo existente y obliga a ejecutar web_search", async () => {
    gateway.mockResolvedValue(events(output("Bogotá es la capital.", ["https://gov.co/capital"])));
    const result = await buscarEvidencias([{ role: "user", content: "Capital de Colombia" }]);
    const request = gateway.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      model: "openai/gpt-6.1-sol",
      tools: [{ type: "web_search" }],
      tool_choice: "required",
    });
    expect(result.sources).toEqual([{ title: "Fuente", url: "https://gov.co/capital" }]);
    expect(result.text).toBe("Bogotá es la capital.");
  });

  it("conserva como máximo cinco sitios únicos de las citas reales", async () => {
    gateway.mockResolvedValue(
      events(
        output("Evidencia", [
          "https://www.uno.co/a",
          "https://uno.co/b",
          "https://dos.co",
          "https://tres.co",
          "https://cuatro.co",
          "https://cinco.co",
          "https://seis.co",
          "javascript:alert(1)",
        ]),
      ),
    );
    const result = await buscarEvidencias([{ role: "user", content: "Pregunta" }]);
    expect(result.sources.map((s) => s.url)).toEqual([
      "https://www.uno.co/a",
      "https://dos.co/",
      "https://tres.co/",
      "https://cuatro.co/",
      "https://cinco.co/",
    ]);
  });

  it("no declara fuentes si no se ejecutó la búsqueda o no hubo citas", async () => {
    gateway.mockResolvedValue(events(output("Texto", ["https://gov.co"], false)));
    expect(await buscarEvidencias([])).toEqual({ text: "", sources: [] });
    gateway.mockResolvedValue(events(output("Texto", [])));
    expect(await buscarEvidencias([])).toEqual({ text: "", sources: [] });
  });

  it("rechaza evidencias insuficientes y búsquedas incompletas", async () => {
    gateway.mockResolvedValue(events(output("SIN_RESPUESTA", ["https://gov.co"])));
    expect(await buscarEvidencias([])).toEqual({ text: "", sources: [] });
    gateway.mockResolvedValue({ async *[Symbol.asyncIterator]() {} });
    await expect(buscarEvidencias([])).rejects.toThrow("Búsqueda incompleta");
  });
});
