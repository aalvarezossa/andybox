import { describe, expect, it } from "vitest";

import { avisoGeneracion, esAltoImpacto, ocultarDatos } from "@/lib/privacidad";

describe("ocultarDatos", () => {
  it("oculta un correo", () => {
    expect(ocultarDatos("Escríbeme a ana.perez+1@correo.com.co")).toBe("Escríbeme a [correo]");
  });

  it("oculta un celular colombiano", () => {
    expect(ocultarDatos("Mi celular es 3001234567")).toBe("Mi celular es [celular]");
  });

  it("oculta documento y correo en el mismo texto", () => {
    expect(ocultarDatos("Cédula 1020304050, correo juan@mail.com")).toBe("Cédula [documento], correo [correo]");
  });

  it("no toca los números cortos de una frase normal", () => {
    expect(ocultarDatos("Tengo 20 años y 2 hermanos")).toBe("Tengo 20 años y 2 hermanos");
  });
});

describe("esAltoImpacto", () => {
  it("detecta los temas de alto impacto", () => {
    expect(esAltoImpacto("Tengo DOLOR de cabeza, ¿qué medicamento tomo?")).toBe(true);
    expect(esAltoImpacto("¿Cómo subo mis notas?")).toBe(true);
    expect(esAltoImpacto("¿Puedo sacar dinero del cajero?")).toBe(true);
    expect(esAltoImpacto("¿Cuál es la capital de Francia?")).toBe(false);
  });
});

describe("avisoGeneracion", () => {
  it("cuenta y nombra las fuentes", () => {
    const aviso = avisoGeneracion(["wikipedia.org", "eltiempo.com"]);
    expect(aviso).toContain("2 fuentes");
    expect(aviso).toContain("wikipedia.org, eltiempo.com");
  });

  it("sin fuentes, advierte", () => {
    expect(avisoGeneracion([])).toBe("Respuesta generada con IA sin fuentes: verifícala antes de usarla.");
  });
});
