import {
  COMPETENCIA_OPCOES,
  COMPETENCIAS_MENTOR,
  type FormularioCampo,
  type RespostaValor,
} from "./forms/schema";

// A autoavaliação do mentor (checklist "competencias_mentor") é binária:
// "Já faço bem" ou "Preciso desenvolver", nas mesmas dez competências no
// começo e no fim. A retrospectiva mostra cada uma, não só a contagem.

/** Nome curto de cada competência, na ordem oficial do instrumento, para
 *  caber na leitura da roda. O texto inteiro segue no item. */
export const COMPETENCIAS_CURTAS = [
  "Escuta atenta",
  "Perguntas abertas",
  "Sustentar o silêncio",
  "Feedback no comportamento",
  "Nomear progressos",
  "Admitir que não sei",
  "Postura sem julgamento",
  "Cumprir combinados",
  "Separar os projetos de vida",
  "Acionar apoio",
] as const;

export type ItemCompetencia = {
  id: string;
  rotulo: string;
  curto: string;
  /** true: "Já faço bem"; false: "Preciso desenvolver"; null: sem marcação. */
  inicio: boolean | null;
  fim: boolean | null;
};

type Aplicacao = { respostas: Record<string, RespostaValor> } | null;

function marcacao(valor: RespostaValor | undefined): boolean | null {
  if (valor === COMPETENCIA_OPCOES[0]) return true;
  if (valor === COMPETENCIA_OPCOES[1]) return false;
  return null;
}

/** Uma linha por competência do instrumento (campos `comp_1..comp_10`).
 *  Só entram as que têm marcação em ao menos uma das duas aplicações. */
export function itensDaAutoavaliacao(
  campos: readonly FormularioCampo[],
  inicio: Aplicacao,
  fim: Aplicacao,
): ItemCompetencia[] {
  return COMPETENCIAS_MENTOR.flatMap((rotulo, i) => {
    const id = `comp_${i + 1}`;
    if (!campos.some((c) => c.id === id)) return [];
    const item: ItemCompetencia = {
      id,
      rotulo,
      curto: COMPETENCIAS_CURTAS[i],
      inicio: inicio ? marcacao(inicio.respostas[id]) : null,
      fim: fim ? marcacao(fim.respostas[id]) : null,
    };
    return item.inicio == null && item.fim == null ? [] : [item];
  });
}

export type MovimentoCompetencia = "cresceu" | "manteve" | "desenvolvendo" | "recuou" | "unica";

/** O que aconteceu com a competência entre as duas marcações. */
export function movimentoDa(item: Pick<ItemCompetencia, "inicio" | "fim">): MovimentoCompetencia {
  if (item.inicio == null || item.fim == null) return "unica";
  if (item.fim && !item.inicio) return "cresceu";
  if (item.fim && item.inicio) return "manteve";
  if (!item.fim && item.inicio) return "recuou";
  return "desenvolvendo";
}

export type LeituraCompetencias = {
  cresceram: ItemCompetencia[];
  mantidas: ItemCompetencia[];
  desenvolvendo: ItemCompetencia[];
  recuaram: ItemCompetencia[];
  /** A frase grande da tela, sem número inventado: conta só o que mudou. */
  manchete: string;
};

const POR_EXTENSO = ["nenhuma", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];

function quantas(n: number) {
  return POR_EXTENSO[n] ?? String(n);
}

export function leituraDasCompetencias(
  itens: readonly ItemCompetencia[],
): LeituraCompetencias {
  const de = (m: MovimentoCompetencia) => itens.filter((i) => movimentoDa(i) === m);
  const cresceram = de("cresceu");
  const mantidas = de("manteve");
  const desenvolvendo = de("desenvolvendo");
  const recuaram = de("recuou");
  const n = cresceram.length;
  const manchete =
    n === 1
      ? `${cresceram[0].curto} virou “já faço bem”`
      : n > 1
        ? `${quantas(n).replace(/^./u, (c) => c.toUpperCase())} competências viraram “já faço bem”`
        : mantidas.length > 0
          ? `${quantas(mantidas.length).replace(/^./u, (c) => c.toUpperCase())} ${mantidas.length === 1 ? "competência firme" : "competências firmes"} do começo ao fim`
          : "Seu jeito de orientar, do começo até agora";
  return { cresceram, mantidas, desenvolvendo, recuaram, manchete };
}
