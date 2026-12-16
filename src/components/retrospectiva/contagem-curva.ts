import type { MotionValue } from "motion/react";

/** Espera antes de a contagem arrancar, para a resposta ficar opaca. */
export const ESPERA_CONTAGEM_MS = 600;

// A posição é contínua: o rolo nunca estaciona num algarismo, então a
// contagem não anda aos saltos. `posicao` = `atual` + `giro`; rede, marcas e
// folhas desenham pela mesma régua.
const PICO_CONTAGEM = 0.35;

export function passoDaContagem(ms: number, alvo: number, duracao: number) {
  if (!alvo) return { atual: 0, giro: 0, posicao: 0 };
  const t = Math.max(0, Math.min(1, (ms - ESPERA_CONTAGEM_MS) / duracao));
  if (t >= 1) return { atual: alvo, giro: 0, posicao: alvo };
  // Duas parábolas com a mesma inclinação no pico: arranca macio, chega à
  // velocidade máxima a 35% do tempo e pousa devagar no total.
  const k = PICO_CONTAGEM;
  const curva = t < k ? (t * t) / k : 1 - ((1 - t) * (1 - t)) / (1 - k);
  const posicao = alvo * curva;
  const atual = Math.floor(posicao);
  return { atual, giro: posicao - atual, posicao };
}

/**
 * Chama `aoQuadro(ms)` com os ms desde o mount, no relógio da cena, até a
 * contagem pousar. Número, rede e folhas partilham este mesmo relógio.
 */
export function seguirContagem(
  tempo: MotionValue<number>,
  duracao: number,
  aoQuadro: (ms: number) => void,
) {
  const inicio = tempo.get();
  aoQuadro(0);
  const cancelar = tempo.on("change", (agora) => {
    const ms = agora - inicio;
    aoQuadro(ms);
    if (ms >= ESPERA_CONTAGEM_MS + duracao) cancelar();
  });
  return cancelar;
}
