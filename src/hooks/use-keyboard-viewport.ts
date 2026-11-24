import { useEffect, useState } from "react";

export type KeyboardViewport = { height: number; top: number; open: boolean };

/**
 * Sigue el área realmente visible de la pantalla. En móvil el teclado la reduce sin que
 * cambie el alto de la página (iOS), así que el chat usa estos valores para no quedar tapado.
 * Devuelve null hasta que el navegador informa el área visible.
 */
export function useKeyboardViewport(): KeyboardViewport | null {
  const [vp, setVp] = useState<KeyboardViewport | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    let width = vv.width;
    let full = vv.height; // alto mayor visto con este ancho: la pantalla sin teclado

    const update = () => {
      if (vv.scale > 1.01) return; // con zoom de pellizco no se toca el diseño
      if (Math.abs(vv.width - width) > 1) {
        width = vv.width;
        full = vv.height;
      }
      full = Math.max(full, vv.height);
      setVp({
        height: Math.round(vv.height),
        top: Math.round(vv.offsetTop),
        open: touch && vv.height < full - 150,
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  return vp;
}
