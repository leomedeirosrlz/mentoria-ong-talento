import { planejarTravaKit } from "./espera";
import { planejarCreditosNovos } from "./ledger";
import { janelaAbertaEm } from "./tempo";
import type { CreditoCampanha, EstadoEsperaCampanhaInput, JanelaCampanha } from "./types";

/** Planejador puro do tick: devolve escritas necessárias, sem persistir nada.
 *  Depois do fim da janela a trava pode continuar, mas nenhum ponto novo é
 *  planejado. */
export function planejarConsolidacao(input: {
  agora: Date;
  janela: JanelaCampanha;
  creditosDerivados: readonly CreditoCampanha[];
  creditosLedger: readonly CreditoCampanha[];
  kit: Omit<EstadoEsperaCampanhaInput, "agora" | "janela">;
}): {
  creditacaoAberta: boolean;
  creditosNovos: CreditoCampanha[];
  travaKit: ReturnType<typeof planejarTravaKit>;
} {
  const creditacaoAberta = janelaAbertaEm(input.agora, input.janela);
  return {
    creditacaoAberta,
    creditosNovos: creditacaoAberta
      ? planejarCreditosNovos(input.creditosDerivados, input.creditosLedger)
      : [],
    travaKit: planejarTravaKit({
      ...input.kit,
      agora: input.agora,
      janela: input.janela,
    }),
  };
}
