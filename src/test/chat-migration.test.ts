// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { search, generate } = vi.hoisted(() => ({ search: vi.fn(), generate: vi.fn() }));
vi.mock("@/lib/busqueda.server", async (original) => ({
  ...(await original<typeof import("@/lib/busqueda.server")>()),
  buscarEvidencias: search,
}));
vi.mock("@/lib/openrouter.server", async (original) => ({
  ...(await original<typeof import("@/lib/openrouter.server")>()),
  redactarOpenRouter: generate,
}));
import { answerEvents } from "@/lib/chat.server";
import { OpenRouterError } from "@/lib/openrouter.server";
import { preguntar } from "@/lib/chat-client";
import type { ChatEvent } from "@/lib/chat.schema";

const sources = [{ title: "Gobierno", url: "https://gov.co/noticia" }];
beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEY", "clave-ficticia-de-prueba");
  search.mockResolvedValue({ text: "Hecho verificado", sources });
  generate.mockImplementation(async function* () {
    yield "La respuesta ";
    yield "está verificada.";
  });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function collect(q = "Pregunta") {
  const events: ChatEvent[] = [];
  for await (const e of answerEvents(q, [])) events.push(e);
  return events;
}

describe("Migración sin cambios en la pantalla ni en NDJSON", () => {
  it("envía texto acumulado y conserva fuentes y aviso en el resultado final", async () => {
    const events = await collect();
    expect(events).toEqual([
      { t: "text", text: "La respuesta" },
      { t: "text", text: "La respuesta está verificada." },
      {
        t: "done",
        result: {
          kind: "answer",
          text: "La respuesta está verificada.",
          sources,
          aviso: "Respuesta generada con IA a partir de 1 fuente: gov.co.",
          altoImpacto: false,
        },
      },
    ]);
  });

  it("protege datos personales e historial antes de ambos proveedores y conserva alto impacto", async () => {
    const events: ChatEvent[] = [];
    for await (const event of answerEvents(
      "Dolor. Correo ana@mail.co, celular 3001234567, documento 12345678, tengo 20 años y 2 hermanos",
      [{ role: "user", text: "Correo otra@mail.co" }],
    ))
      events.push(event);
    expect(search.mock.calls[0]?.[0]).toEqual([
      { role: "user", content: "Correo [correo]" },
      {
        role: "user",
        content:
          "Dolor. Correo [correo], celular [celular], documento [documento], tengo 20 años y 2 hermanos",
      },
    ]);
    const input = JSON.stringify(generate.mock.calls[0]?.[0]);
    expect(input).not.toContain("ana@mail.co");
    expect(input).not.toContain("3001234567");
    expect(input).not.toContain("12345678");
    expect(events.at(-1)).toMatchObject({ t: "done", result: { altoImpacto: true } });
  });

  it("no llama a ERNIE ni inventa fuentes cuando no hay evidencias", async () => {
    search.mockResolvedValue({ text: "", sources: [] });
    expect(await collect()).toEqual([
      { t: "done", result: { kind: "unknown", altoImpacto: false } },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("conserva SIN_RESPUESTA y respuestas vacías como desconocidas", async () => {
    generate.mockImplementation(async function* () {
      yield "SIN_";
      yield "RESPUESTA";
    });
    expect(await collect()).toEqual([
      { t: "done", result: { kind: "unknown", altoImpacto: false } },
    ]);
    generate.mockImplementation(async function* () {});
    expect(await collect()).toEqual([
      { t: "done", result: { kind: "unknown", altoImpacto: false } },
    ]);
  });

  it("devuelve un error de Lovable sin intentar generar cuando falla la búsqueda", async () => {
    search.mockRejectedValue(new Error("no disponible"));
    const result = await collect();
    expect(result.at(-1)).toMatchObject({ t: "done", result: { kind: "error" } });
    expect(generate).not.toHaveBeenCalled();
  });

  it("devuelve error después de texto parcial sin fallback", async () => {
    generate.mockImplementation(async function* () {
      yield "Una parte";
      throw new OpenRouterError(429);
    });
    const events = await collect();
    expect(events[0]).toEqual({ t: "text", text: "Una parte" });
    expect(events.at(-1)).toMatchObject({ t: "done", result: { kind: "error" } });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("el lector actual recibe los mismos eventos NDJSON por POST /api/chat", async () => {
    const events = await collect();
    const wire = events.map((e) => JSON.stringify(e) + "\n").join("");
    const bytes = new TextEncoder().encode(wire);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            for (let i = 0; i < bytes.length; i += 9) c.enqueue(bytes.slice(i, i + 9));
            c.close();
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onText = vi.fn();
    const result = await preguntar({ question: "Pregunta", history: [] }, onText);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/chat");
    expect(onText.mock.calls.map((call) => call[0])).toEqual([
      "La respuesta",
      "La respuesta está verificada.",
    ]);
    expect(result).toMatchObject({ kind: "answer", sources });
  });
});
