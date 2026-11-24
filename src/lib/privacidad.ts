// Reglas de privacidad y transparencia de AndyBox. Sin dependencias: se usan en el navegador y en el servidor.

/** Oculta correos, celulares colombianos y documentos. El celular va antes que el documento. */
export function ocultarDatos(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]")
    .replace(/\b3\d{9}\b/g, "[celular]")
    .replace(/\b\d{6,10}\b/g, "[documento]");
}

export const PALABRAS_ALTO_IMPACTO = [
  "dolor", "medicamento", "medicina", "dosis", "síntoma", "sintoma", "diagnóstico", "diagnostico", "enfermedad",
  "notas", "calificación", "calificacion", "examen",
  "sacar", "dinero", "préstamo", "prestamo", "deuda", "inversión", "inversion", "crédito", "credito",
  "demanda", "contrato", "legal",
];

/** Indica si la pregunta toca salud, notas, dinero u otro tema donde un error cuesta caro. */
export function esAltoImpacto(pregunta: string): boolean {
  return PALABRAS_ALTO_IMPACTO.some((p) => pregunta.toLowerCase().includes(p));
}

/** Aviso que acompaña cada respuesta: cuenta y nombra las fuentes, o advierte si no hay. */
export function avisoGeneracion(fuentes: string[]): string {
  if (fuentes.length === 0) return "Respuesta generada con IA sin fuentes: verifícala antes de usarla.";
  return `Respuesta generada con IA a partir de ${fuentes.length} ${fuentes.length === 1 ? "fuente" : "fuentes"}: ${fuentes.join(", ")}.`;
}
