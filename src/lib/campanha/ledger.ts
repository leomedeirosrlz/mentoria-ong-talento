import type { CreditoCampanha, CreditoExibicaoCampanha } from "./types";

export function totalPontos(creditos: readonly CreditoCampanha[]): number {
  return creditos.reduce((total, credito) => total + credito.pontos, 0);
}

/** União derivado agora ∪ ledger por chave. O ledger vence porque é o
 *  registro permanente; o derivado ausente nele aparece como prévia
 *  “a consolidar”. Repetição da mesma chave nunca credita duas vezes. */
export function unirDerivadoLedger(
  derivados: readonly CreditoCampanha[],
  ledger: readonly CreditoCampanha[]
): { creditos: CreditoExibicaoCampanha[]; total: number; totalAConsolidar: number } {
  const porChave = new Map<string, CreditoExibicaoCampanha>();
  for (const credito of ledger) {
    if (!porChave.has(credito.chave)) {
      porChave.set(credito.chave, {
        ...credito,
        estadoConsolidacao: "consolidado",
        fonte: "ledger",
      });
    }
  }
  for (const credito of derivados) {
    if (!porChave.has(credito.chave)) {
      porChave.set(credito.chave, {
        ...credito,
        estadoConsolidacao: "a_consolidar",
        fonte: "derivado",
      });
    }
  }
  const creditos = [...porChave.values()].sort((a, b) => a.chave.localeCompare(b.chave));
  return {
    creditos,
    total: totalPontos(creditos),
    totalAConsolidar: totalPontos(creditos.filter((c) => c.estadoConsolidacao === "a_consolidar")),
  };
}

/** Parte pura do job de créditos: calcula o que ainda falta gravar. Não
 *  escreve nada e é idempotente porque ledger ∪ derivado é por chave. */
export function planejarCreditosNovos(
  derivados: readonly CreditoCampanha[],
  ledger: readonly CreditoCampanha[]
): CreditoCampanha[] {
  const existentes = new Set(ledger.map((credito) => credito.chave));
  const vistos = new Set<string>();
  const novos: CreditoCampanha[] = [];
  for (const credito of derivados) {
    if (existentes.has(credito.chave) || vistos.has(credito.chave)) continue;
    vistos.add(credito.chave);
    novos.push(credito);
  }
  return novos;
}
