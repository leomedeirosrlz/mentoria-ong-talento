"use client";

import { useCallback } from "react";

/** Ref pro campo de busca controlado que já vem pronto do servidor. O que a
 *  pessoa digita antes de a página responder fica só no DOM: o estado segue
 *  vazio, a lista não filtra e o próximo render apaga o texto. O ref roda
 *  junto com a hidratação, antes desse render, e leva o texto pro estado.
 *  `adotar` precisa ser estável (o setState serve). */
export function useBuscaAntesDeHidratar(adotar: (texto: string) => void) {
  return useCallback(
    (el: HTMLInputElement | null) => {
      if (el && el.value !== el.defaultValue) adotar(el.value);
    },
    [adotar],
  );
}
