"use client";

import { useEffect, useState } from "react";

/** Cada tempo é a duração de uma leitura, antes da próxima revelação.
 * Ao trocar de aba, guarda exatamente o tempo que ainda faltava. */
export function useBatida(pausas: readonly number[], parado: boolean) {
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    if (parado || indice >= pausas.length) return;
    let restante = pausas[indice];
    let inicio = 0;
    let timer: number | undefined;
    const pausar = () => {
      if (timer === undefined) return;
      window.clearTimeout(timer);
      restante = Math.max(0, restante - (performance.now() - inicio));
      timer = undefined;
    };
    const retomar = () => {
      if (document.hidden) {
        pausar();
        return;
      }
      if (timer !== undefined) return;
      inicio = performance.now();
      timer = window.setTimeout(() => setIndice(indice + 1), restante);
    };
    retomar();
    document.addEventListener("visibilitychange", retomar);
    return () => {
      pausar();
      document.removeEventListener("visibilitychange", retomar);
    };
  }, [indice, pausas, parado]);
  return [
    parado ? pausas.length : indice,
    () => setIndice(pausas.length),
  ] as const;
}
