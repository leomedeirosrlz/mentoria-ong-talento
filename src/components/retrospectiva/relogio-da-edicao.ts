"use client";

import { useEffect } from "react";
import type { MotionValue } from "motion/react";
import type { EtapaRetroId } from "./arte-edicao";

export function ritmoDaCena(
  etapa: EtapaRetroId,
  marcosHoras: number,
  doisGrupos: boolean,
  doisRecados: boolean,
) {
  // O contador segura cada marco por 2,2 s. A última placa tem seu próprio tempo de leitura.
  const duracoes: Record<EtapaRetroId, number> = {
    abertura: 3200,
    primeira_conversa: 9600,
    intervalo: 5200,
    encontros_horas:
      2850 + (marcosHoras + 1) * 1350 + marcosHoras * 2200 + 4100,
    assuntos: 10000,
    perfil: 9400,
    combinados: doisGrupos ? 15600 : 9400,
    liza: doisRecados ? 13300 : 7800,
    roda: 5200,
    escolha: 5200,
    card: 4600,
  };
  const aguardaGesto = ["abertura", "roda", "escolha", "card"].includes(etapa);
  return { duracao: duracoes[etapa], aguardaGesto };
}

export function useReproduzirCena(
  tempo: MotionValue<number>,
  duracao: number,
  pausado: boolean,
  noFim: () => void,
) {
  useEffect(() => {
    if (pausado || tempo.get() >= duracao) return;
    let frame = 0;
    let anterior = 0;
    const desenhar = (agora: number) => {
      tempo.set(Math.min(duracao, tempo.get() + Math.max(0, agora - anterior)));
      anterior = agora;
      if (tempo.get() >= duracao) noFim();
      else frame = requestAnimationFrame(desenhar);
    };
    const visibilidade = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && tempo.get() < duracao) {
        anterior = performance.now();
        frame = requestAnimationFrame(desenhar);
      }
    };
    visibilidade();
    document.addEventListener("visibilitychange", visibilidade);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibilidade);
    };
  }, [tempo, duracao, pausado, noFim]);
}
