import { retrospectivaDesbloqueada } from "./retrospectiva";
import type { DuplaStatus, Trilha } from "./types";

// Gate puro da retrospectiva por pessoa — separado de retrospectiva.ts pra
// não fechar ciclo com jornada.ts (que já é importado por retrospectiva.ts).

/** Recorte mínimo de uma jornada para o gate por pessoa. Os dados já existem
 *  nas projeções atuais (`jovem_duplas` + `encontros`; `duplas` no adulto),
 *  então a regra fica em TS puro e não pede SQL novo. */
export type JornadaGateRetrospectiva = {
  trilha: Trilha;
  status: DuplaStatus;
  iniciada_em: string | null;
  encerrada_em?: string | null;
  encontros: { numero: number; status: string }[];
};

/** Gate da pessoa agregada: libera quando pelo menos uma jornada da pessoa
 *  está desbloqueada E tem conteúdo realizado nessa mesma jornada. Uma dupla
 *  viva apenas parcial não abre a edição; uma jornada fechada vazia também
 *  não. Depois que um capítulo destrava, a composição decide quais outros
 *  capítulos significativos entram (inclusive parciais), sem depender da
 *  dupla única escolhida pela RPC `jovem_jornada`. */
export function retroLiberadaParaPessoa(
  jornadas: readonly JornadaGateRetrospectiva[],
  hoje: Date = new Date(),
): boolean {
  return jornadas.some(
    (jornada) =>
      retrospectivaDesbloqueada(jornada, hoje) &&
      jornada.encontros.some((e) => e.status === "realizado"),
  );
}
