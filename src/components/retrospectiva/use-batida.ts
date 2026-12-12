"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { MotionValue } from "motion/react";

export const TempoDaCena = createContext<MotionValue<number> | null>(null);

/** Os marcos, contadores e indicador leem o mesmo tempo de tela. */
export function useBatida(pausas: readonly number[], parado: boolean) {
  const tempo = useContext(TempoDaCena);
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    if (!tempo || parado) return;
    const inicio = tempo.get();
    let proxima = 0;
    let marco = pausas[0];
    return tempo.on("change", (agora) => {
      while (proxima < pausas.length && agora - inicio >= marco) {
        proxima++;
        marco += pausas[proxima] ?? 0;
        setIndice(proxima);
      }
    });
  }, [tempo, pausas, parado]);
  return parado ? pausas.length : indice;
}
