"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { MotionValue } from "motion/react";

export const TempoDaCena = createContext<MotionValue<number> | null>(null);

/** Os marcos, contadores e indicador leem o mesmo tempo de tela. */
export function useBatida(pausas: readonly number[], parado: boolean) {
  const tempo = useContext(TempoDaCena);
  const inicio = useRef(0);
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    if (!tempo || parado) return;
    inicio.current = tempo.get();
    let proxima = 0;
    let marco = pausas[0];
    return tempo.on("change", (agora) => {
      while (proxima < pausas.length && agora - inicio.current >= marco) {
        proxima++;
        marco += pausas[proxima] ?? 0;
        setIndice(proxima);
      }
    });
  }, [tempo, pausas, parado]);
  const marcar = (etapa: number) => {
    const fim =
      inicio.current + pausas.slice(0, etapa).reduce((a, b) => a + b, 0);
    if (tempo && tempo.get() < fim) tempo.set(fim);
    setIndice(etapa);
  };
  return [
    parado ? pausas.length : indice,
    () => marcar(pausas.length),
    () => marcar(Math.min(indice + 1, pausas.length)),
  ] as const;
}
