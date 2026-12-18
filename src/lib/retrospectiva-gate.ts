import { retrospectivaDesbloqueada } from "./retrospectiva";

// Gate puro da retrospectiva por pessoa — separado de retrospectiva.ts pra
// não fechar ciclo com jornada.ts (que já é importado por retrospectiva.ts).

/** Recorte mínimo de uma jornada para o gate por pessoa: só o conteúdo
 *  realizado importa. Status da dupla, trilha e datas não travam mais a
 *  elegibilidade. */
export type JornadaGateRetrospectiva = {
  encontros: readonly { numero: number; status: string }[];
};

/** Gate da pessoa agregada: libera quando pelo menos uma jornada da pessoa
 *  tem ao menos um encontro/sessão realizado (conteúdo real). Jornada com
 *  0 realizados fica fora, mesmo fechada; qualquer estágio com realizado
 *  entra, inclusive parcial no 13º. A fase "completa" é rótulo separado. */
export function retroLiberadaParaPessoa(
  jornadas: readonly JornadaGateRetrospectiva[],
): boolean {
  return jornadas.some((jornada) => retrospectivaDesbloqueada(jornada));
}
