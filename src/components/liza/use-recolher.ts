"use client";

import { useEffect, useState } from "react";

/** Quanto o dedo precisa andar numa direção pra contar como intenção: tremor
 *  e a barra do navegador recolhendo ficam abaixo disso. */
const FOLGA = 32;

/** true enquanto a pessoa desce a página. No celular o botão da Liza flutua
 *  sobre as listas: descendo ele sai da frente do que se está lendo e do
 *  botão da última linha; subindo, ou no topo, volta. */
export function useRecolherAoDescer(ligado: boolean): boolean {
  const [recolhido, setRecolhido] = useState(false);
  useEffect(() => {
    if (!ligado) return;
    let ancora = window.scrollY;
    let descendo = false;
    const aoRolar = () => {
      const y = Math.max(0, window.scrollY);
      if (y < FOLGA) {
        ancora = y;
        descendo = false;
      } else if (descendo ? y > ancora : y < ancora) {
        ancora = y;
      } else if (Math.abs(y - ancora) > FOLGA) {
        descendo = y > ancora;
        ancora = y;
      }
      setRecolhido(descendo);
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, [ligado]);
  return ligado && recolhido;
}
