"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** Decide no início do gesto. Um pequeno desvio vertical é natural ao folhear com o polegar. */
export function eixoDaFolha(dx: number, dy: number) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return null;
  return Math.abs(dx) >= Math.abs(dy) * 0.92 ? "x" : "y";
}

/** Um gesto do trackpad vira uma folha. A inércia continua pertencendo ao mesmo eixo. */
export function useFolhear(
  ref: RefObject<HTMLElement | null>,
  ativo: boolean,
  virar: (passo: 1 | -1, eixo: "x" | "y") => void,
  aceitaVertical?: (passo: 1 | -1) => boolean,
) {
  const aoVirar = useRef(virar);
  const vertical = useRef(aceitaVertical);
  useLayoutEffect(() => {
    aoVirar.current = virar;
    vertical.current = aceitaVertical;
  }, [virar, aceitaVertical]);
  useEffect(() => {
    const el = ref.current;
    if (!ativo || !el) return;
    let ultima = -Infinity,
      somaX = 0,
      somaY = 0,
      consumido = false;
    let eixo: "x" | "y" | null = null;
    let gestoLocal = false;
    function roda(e: WheelEvent) {
      if (e.ctrlKey) return;
      const unidade = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el!.clientWidth : 1;
      const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unidade;
      const dy = e.shiftKey ? 0 : e.deltaY * unidade;
      const agora = performance.now();
      const delta = eixo === "y" ? dy : dx;
      const soma = eixo === "y" ? somaY : somaX;
      if (agora - ultima > 160 || (consumido && Math.abs(delta) > 6 && delta * soma < 0)) {
        somaX = somaY = 0;
        consumido = false;
        eixo = null;
      }
      ultima = agora;
      somaX += dx;
      somaY += dy;
      if (!eixo) {
        eixo = eixoDaFolha(somaX, somaY);
        gestoLocal =
          eixo === "x" || (eixo === "y" && Boolean(vertical.current?.(somaY > 0 ? 1 : -1)));
      }
      if (eixo && !gestoLocal) return;
      const percurso = eixo === "y" ? somaY : somaX;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (eixo && !consumido && Math.abs(percurso) >= 16) {
        consumido = true;
        aoVirar.current(percurso > 0 ? 1 : -1, eixo);
      }
    }
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, [ativo, ref]);
}
