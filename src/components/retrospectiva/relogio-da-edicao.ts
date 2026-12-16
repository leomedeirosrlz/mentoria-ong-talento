"use client";

import { useEffect } from "react";
import type { MotionValue } from "motion/react";
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";
import type { EtapaRetroId } from "./arte-edicao";

import { INTERVALO_AREA_RODA } from "@/lib/retrospectiva-agregada-telas";
export { INTERVALO_AREA_RODA };

export function ritmoDaCena(
  etapa: EtapaRetroId,
  marcosHoras: number,
  doisRecados: boolean,
  areasDaRoda = 0,
) {
  // O contador segura cada marco por 2,2 s. A última placa tem seu próprio tempo de leitura.
  const duracoes: Record<EtapaRetroId, number> = {
    abertura: ABERTURA.fim,
    primeira_conversa: 9600,
    intervalo: 5200,
    encontros_horas:
      2850 + (marcosHoras + 1) * 1350 + marcosHoras * 2200 + 4100,
    assuntos: 10000,
    perfil: 9400,
    combinados: 4700,
    liza: doisRecados ? 14200 : 8900,
    roda: 5200 + (areasDaRoda > 1 ? areasDaRoda * INTERVALO_AREA_RODA : 0),
    escolha: 5200,
    card: 4600,
    virada_capitulo: 5400,
  };
  return duracoes[etapa];
}

export function useReproduzirCena(
  tempo: MotionValue<number>,
  duracao: number,
  pausado: boolean,
) {
  useEffect(() => {
    if (pausado || tempo.get() >= duracao) return;
    let frame = 0;
    let anterior = 0;
    const desenhar = (agora: number) => {
      tempo.set(Math.min(duracao, tempo.get() + Math.max(0, agora - anterior)));
      anterior = agora;
      if (tempo.get() < duracao) frame = requestAnimationFrame(desenhar);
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
  }, [tempo, duracao, pausado]);
}
