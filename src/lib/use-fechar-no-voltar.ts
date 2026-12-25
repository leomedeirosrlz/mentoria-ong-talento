"use client";

import { useEffect, useId, useRef } from "react";

import { desempilharModal, empilharModal } from "@/lib/pilha-de-modais";

/** `aberto` controla o ciclo; `fechar` deve fechar o modal (via actions do
 *  Base UI ou o setter do dono). */
export function useFecharNoVoltar(aberto: boolean, fechar: () => void) {
  const id = useId();
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  }, [fechar]);

  useEffect(() => {
    if (!aberto) return;
    empilharModal(id, () => fecharRef.current());
    return () => desempilharModal(id);
  }, [aberto, id]);
}
