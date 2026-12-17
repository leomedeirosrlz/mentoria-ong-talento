import type { Json } from "./database.types";

export type EstadoItemFila = "rascunho" | "revisada" | "publicada" | "rejeitada";

export type ItemFilaRevisao = {
  id: string;
  papel_leitura: "jovem" | "mentor";
  versao: number;
  montagem_cenas: Json;
  estado: EstadoItemFila;
  motivo_rejeicao: string | null;
  conectorOmitido: boolean;
  gerado_em: string;
  criado_em: string;
  leitor_nome: string | null;
  publicadaAnterior: {
    versao: number;
    montagem_cenas: Json;
    fontes_hash: string;
  } | null;
};

export type ResumoProgressoFila = {
  total: number;
  posicao: number;
  pendentes: number;
  aprovadas: number;
  publicadas: number;
  rejeitadas: number;
  decididas: number;
  comConectorOmitido: number;
};

const ROTULOS_ESTADO: Record<
  EstadoItemFila,
  { rotulo: string; subrotulo: string; feito: boolean }
> = {
  rascunho: { rotulo: "Pendente", subrotulo: "rascunho", feito: false },
  revisada: { rotulo: "Aprovada", subrotulo: "revisada", feito: true },
  publicada: { rotulo: "Publicada", subrotulo: "publicada", feito: true },
  rejeitada: { rotulo: "Rejeitada", subrotulo: "rejeitada", feito: true },
};

/** Verdadeiro quando o item saiu do estado pendente (rascunho). */
export function itemDecidido(estado: EstadoItemFila): boolean {
  return estado !== "rascunho";
}

/** Rótulo consistente com o vocabulário real da fila (rascunho/revisada/publicada/rejeitada). */
export function rotuloEstadoItem(estado: EstadoItemFila) {
  return ROTULOS_ESTADO[estado];
}

/** Papel de leitura da edição na linguagem da pessoa, não do banco. */
export function rotuloPapelLeitura(papel: ItemFilaRevisao["papel_leitura"]): string {
  return papel === "jovem" ? "Mentorado" : "Mentor";
}

/** Resume o progresso da sessão a partir dos estados reais persistidos. */
export function resumoProgressoFila(
  itens: ReadonlyArray<Pick<ItemFilaRevisao, "estado" | "conectorOmitido">>,
  indiceAtual: number,
): ResumoProgressoFila {
  const total = itens.length;
  const posicao = total === 0 ? 0 : Math.min(Math.max(0, indiceAtual), total - 1) + 1;
  let pendentes = 0;
  let aprovadas = 0;
  let publicadas = 0;
  let rejeitadas = 0;
  let comConectorOmitido = 0;

  for (const item of itens) {
    if (item.estado === "rascunho") pendentes += 1;
    else if (item.estado === "revisada") aprovadas += 1;
    else if (item.estado === "publicada") publicadas += 1;
    else if (item.estado === "rejeitada") rejeitadas += 1;
    if (item.conectorOmitido) comConectorOmitido += 1;
  }

  return {
    total,
    posicao,
    pendentes,
    aprovadas,
    publicadas,
    rejeitadas,
    decididas: total - pendentes,
    comConectorOmitido,
  };
}

/** Retorna o índice da próxima edição pendente (rascunho), buscando adiante e depois dando a volta. */
export function indiceProximaPendente(
  itens: ReadonlyArray<Pick<ItemFilaRevisao, "id" | "estado">>,
  indiceAtual: number,
  excluirId?: string,
): number | null {
  const total = itens.length;
  if (total === 0) return null;
  const inicio = Math.min(Math.max(0, indiceAtual), total - 1);
  for (let offset = 1; offset < total; offset += 1) {
    const idx = (inicio + offset) % total;
    const candidato = itens[idx];
    if (candidato.estado === "rascunho" && candidato.id !== excluirId) {
      return idx;
    }
  }
  return null;
}

/** Escolhe o índice inicial da fila respeitando itemId da URL ou caindo no primeiro pendente. */
export function indiceInicialDaFila(
  itens: ReadonlyArray<Pick<ItemFilaRevisao, "id" | "estado">>,
  itemIdPreferido?: string | null,
): number {
  if (itens.length === 0) return 0;
  if (itemIdPreferido) {
    const encontrado = itens.findIndex((item) => item.id === itemIdPreferido);
    if (encontrado >= 0) return encontrado;
  }
  const primeiroPendente = itens.findIndex((item) => item.estado === "rascunho");
  return primeiroPendente >= 0 ? primeiroPendente : 0;
}

/** Conta quantos alertas de checklist falharam na montagem de um item. */
export function contarAlertasChecklist(montagemCenas: Json): number {
  if (!montagemCenas || typeof montagemCenas !== "object" || Array.isArray(montagemCenas)) {
    return 0;
  }
  const checklist = (montagemCenas as { checklist?: unknown }).checklist;
  if (!Array.isArray(checklist)) return 0;
  return checklist.filter(
    (entry) =>
      entry &&
      typeof entry === "object" &&
      "ok" in entry &&
      (entry as { ok?: unknown }).ok === false,
  ).length;
}

export type VersaoCoordenacaoBruta = {
  id: string;
  leitor_profile_id: string;
  papel_leitura: "jovem" | "mentor";
  edicao_key: string;
  versao: number;
  fontes_hash: string;
  fatos_snapshot: Json;
  montagem_cenas: Json;
  estado: EstadoItemFila;
  motivo_rejeicao: string | null;
  gerado_em: string;
  criado_em: string;
};

/** Mantém apenas a versão mais alta de cada edição (leitor + papel + edicao_key)
 *  em ordem determinística estável para que decidir um item não embaralhe os índices. */
export function consolidarUltimaVersaoPorEdicao<T extends VersaoCoordenacaoBruta>(
  versoes: ReadonlyArray<T>,
): T[] {
  const porEdicao = new Map<string, T>();
  for (const row of versoes) {
    const chave = `${row.leitor_profile_id}:${row.papel_leitura}:${row.edicao_key}`;
    const atual = porEdicao.get(chave);
    if (!atual || row.versao > atual.versao) {
      porEdicao.set(chave, row);
    }
  }
  return Array.from(porEdicao.values()).sort((a, b) => {
    const diffAlertas =
      contarAlertasChecklist(b.montagem_cenas) -
      contarAlertasChecklist(a.montagem_cenas);
    if (diffAlertas !== 0) return diffAlertas;
    const diffCriado = a.criado_em.localeCompare(b.criado_em);
    if (diffCriado !== 0) return diffCriado;
    return a.id.localeCompare(b.id);
  });
}
