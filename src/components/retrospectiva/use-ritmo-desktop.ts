"use client";

import { useSyncExternalStore } from "react";

const CONSULTA = "(min-width: 768px) and (pointer: fine)";

function observar(atualizar: () => void) {
  const media = window.matchMedia?.(CONSULTA);
  media?.addEventListener("change", atualizar);
  return () => media?.removeEventListener("change", atualizar);
}

const noNavegador = () => Boolean(window.matchMedia?.(CONSULTA).matches);
const noServidor = () => false;

/** No desktop (ponteiro fino, >=768px), o olhar percorre uma tela bem maior;
 *  o ritmo ganha folga de leitura sem alterar o andamento do celular. */
export function useRitmoDesktop() {
  return useSyncExternalStore(observar, noNavegador, noServidor);
}
