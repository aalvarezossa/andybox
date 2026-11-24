// Limpieza del texto de la respuesta. Sin dependencias: se prueba sola.

/** Palabra clave con la que el modelo indica que no encontró una respuesta confiable. */
export const SIN_RESPUESTA = "SIN_RESPUESTA";

const ENLACE = /\s*\(?\[[^\]]*\]\(https?:\/\/[^)\s]+\)\)?/g;
const ENLACE_A_MEDIAS = /\s*\(?\[[^\]]*(\](\([^)]*)?)?$/;

/**
 * Texto que se puede mostrar. Quita los enlaces (las fuentes van aparte) y, mientras la
 * respuesta sigue llegando, retiene lo que aún está a medias: un enlace, una negrita sin
 * cerrar o la palabra clave de "sin respuesta".
 */
export function textoVisible(crudo: string, completa: boolean): string {
  const limpio = crudo.replace(ENLACE, "");
  if (completa) return limpio.trim();

  let t = limpio.replace(ENLACE_A_MEDIAS, "").trim();
  if (t.split("**").length % 2 === 0) t = t.slice(0, t.lastIndexOf("**")).trimEnd();
  if (SIN_RESPUESTA.startsWith(t) || t.includes(SIN_RESPUESTA)) return "";
  return t;
}
