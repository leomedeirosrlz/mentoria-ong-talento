"use client";

import { useSyncExternalStore } from "react";

const CONSULTA = "(prefers-reduced-motion: reduce)";

function observar(atualizar: () => void) {
  const media = window.matchMedia?.(CONSULTA);
  media?.addEventListener("change", atualizar);
  return () => media?.removeEventListener("change", atualizar);
}

const noNavegador = () => Boolean(window.matchMedia?.(CONSULTA).matches);
const noServidor = () => false;

export function useMovimentoReduzido() {
  return useSyncExternalStore(observar, noNavegador, noServidor);
}
