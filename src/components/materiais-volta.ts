"use client";

import { useEffect, useState } from "react";

// Voltar de um documento devolve a biblioteca como estava. O "Voltar" do
// documento é um link novo (não o histórico), então o estado viaja pela
// sessão: gravado ao abrir, consumido uma vez na chegada.

const CHAVE = "materiais:volta";
const atual: Record<string, unknown> = {};

type Volta = { caminho: string; y: number; estado: Record<string, unknown> };

function ler(): Volta | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as Volta | null;
    return v && v.caminho === window.location.pathname ? v : null;
  } catch {
    return null;
  }
}

export function guardarVolta() {
  try {
    sessionStorage.setItem(
      CHAVE,
      JSON.stringify({
        caminho: window.location.pathname,
        y: window.scrollY,
        estado: atual,
      } satisfies Volta)
    );
  } catch {
    // sem sessionStorage a volta só perde a posição
  }
}

/** Rola para onde a pessoa estava e esquece o que foi guardado. */
export function useVoltarAoLugar() {
  useEffect(() => {
    const volta = ler();
    if (!volta) return;
    // depois que os trechos lembrados reabriram e a navegação rolou ao topo
    const t = setTimeout(() => {
      window.scrollTo(0, volta.y);
      sessionStorage.removeItem(CHAVE);
    }, 200);
    return () => clearTimeout(t);
  }, []);
}

/** useState que volta junto quando a pessoa retorna de um documento. */
export function useLembrado<T>(chave: string, inicial: T) {
  const [valor, setValor] = useState<T>(inicial);
  useEffect(() => {
    const volta = ler();
    if (!volta || !(chave in volta.estado)) return;
    const q = requestAnimationFrame(() => setValor(volta.estado[chave] as T));
    return () => cancelAnimationFrame(q);
  }, [chave]);
  useEffect(() => {
    atual[chave] = valor;
  }, [chave, valor]);
  return [valor, setValor] as const;
}
