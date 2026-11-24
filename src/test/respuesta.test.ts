import { describe, expect, it } from "vitest";

import { textoVisible } from "@/lib/respuesta";

describe("textoVisible", () => {
  it("no muestra la palabra clave de 'sin respuesta' mientras llega", () => {
    expect(textoVisible("SIN_", false)).toBe("");
    expect(textoVisible("SIN_RESPUESTA", false)).toBe("");
  });

  it("retiene un enlace a medias y lo quita cuando llega completo", () => {
    expect(textoVisible("Llueve hoy ([clima](https://clima.co/bog", false)).toBe("Llueve hoy");
    expect(textoVisible("Llueve hoy ([clima](https://clima.co/bogota)). Lleva sombrilla", false)).toBe("Llueve hoy. Lleva sombrilla");
  });

  it("retiene una negrita sin cerrar", () => {
    expect(textoVisible("El festivo es el **8 de dic", false)).toBe("El festivo es el");
    expect(textoVisible("El festivo es el **8 de diciembre**", false)).toBe("El festivo es el **8 de diciembre**");
  });

  it("conserva los marcadores de datos ocultos", () => {
    expect(textoVisible("Tu [correo] está oculto", false)).toBe("Tu [correo] está oculto");
  });
});
