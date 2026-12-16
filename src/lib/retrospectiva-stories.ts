import { formatMesAno, toDateStr } from "./ciclo";
import { extraiRodaDaVida } from "./forms/schema";
import type { DadosRetrospectiva } from "./retrospectiva";
import type { AtividadeRetro } from "./retrospectiva-atividade";
import type { ConversasRetro } from "./retrospectiva-conversas";

export interface EncontroStory {
  numero: number;
  dataIso?: string;
  dataCurta: string; // ex: "12 de fevereiro"
  mesAno: string; // ex: "fev. 2026"
  tema: string;
  notaCurta?: string;
}

export interface CombinadoStory {
  id: string;
  titulo: string;
  status: "feito" | "em_aberto";
  registradoEm?: string;
}

export interface AreaRodaStory {
  id: string;
  rotulo: string;
  inicial: number; // 1..10
  formal: number; // 1..10
}

export interface DadosStories {
  comecando: boolean;
  seed: string;
  nome: string;
  turma: string;
  periodo: string;
  inicioTurma: string | null;
  conversas: ConversasRetro;
  encontrosTotal: number;
  encontrosRealizados: number;
  minutosEmDupla: number | null;
  /** Conversas por trás dos minutos (sessão combinada conta uma vez). */
  conversasEmDupla?: number | null;
  atividade: AtividadeRetro;
  /** Lista dos encontros realizados com data e tema reais do registro */
  encontros: EncontroStory[];
  /** Combinados registrados (feitos e em aberto, sem julgar) */
  combinados: CombinadoStory[];
  /** Roda da Vida inicial x formal (null quando ainda não há duas entregas) */
  roda: {
    dataInicial: string;
    dataFormal: string;
    areas: AreaRodaStory[];
  } | null;
}

/** Horas redondas que o relógio celebra ao passar (tarde, meio dia, dia, dois dias). */
export const HORAS_DOS_MARCOS = [4, 12, 24, 48] as const;

/** Os marcos que a contagem atravessa antes do total, no máximo três. */
export function marcosDoTempo(total: number): number[] {
  return HORAS_DOS_MARCOS.filter((horas) => horas < total).slice(-3);
}

export function medidaDeTempo(minutos: number | null) {
  if (minutos == null || minutos <= 0) return null;
  const horas = Math.floor(minutos / 60);
  const sobra = minutos % 60;
  const valor = horas || minutos;
  const unidade = horas
    ? horas === 1
      ? "hora"
      : "horas"
    : minutos === 1
      ? "minuto"
      : "minutos";
  const complemento =
    horas && sobra ? ` e ${sobra} ${sobra === 1 ? "minuto" : "minutos"}` : "";
  return {
    valor,
    horas,
    legenda: unidade + complemento + " em dupla",
    curto:
      horas && sobra
        ? `${horas}h${String(sobra).padStart(2, "0")}`
        : String(valor),
  };
}

type Sessao = {
  id: string;
  sessao_id?: string | null;
  status: string;
  duracao_min: number | null;
};

export function tempoRegistrado(encontros: readonly Sessao[]) {
  const sessoes = new Map<string, number | null>();
  for (const e of encontros) {
    if (e.status !== "realizado") continue;
    const id = e.sessao_id ?? e.id;
    const minutos = e.duracao_min && e.duracao_min > 0 ? e.duracao_min : null;
    sessoes.set(id, sessoes.get(id) ?? minutos);
  }
  // Atribuir um total à dupla exige duração de cada sessão física.
  const tempos = [...sessoes.values()];
  return tempos.length && tempos.every((m): m is number => m !== null)
    ? tempos.reduce((a, b) => a + b, 0)
    : null;
}

/** Quantas conversas de verdade houve: sessão combinada (dois encontros do
 *  cronograma numa conversa só) conta uma vez, como em tempoRegistrado. */
export function conversasRegistradas(encontros: readonly Sessao[]) {
  const sessoes = new Set<string>();
  for (const e of encontros) {
    if (e.status === "realizado") sessoes.add(e.sessao_id ?? e.id);
  }
  return sessoes.size;
}

function civil(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso);
  return Number.isFinite(d.getTime()) ? toDateStr(d) : null;
}

const diaMes = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function dadosStoriesDaJovem(
  dados: DadosRetrospectiva,
  sessoes: Sessao[],
  turma: string,
  atividade: AtividadeRetro = { destaque: null, liza: null },
): DadosStories {
  const encontros = dados.encontros
    .map((e) => {
      const data = civil(e.data);
      return {
        numero: e.numero,
        tema: e.tema ?? "",
        dataIso: data ?? undefined,
        dataCurta: data ? diaMes.format(new Date(data + "T12:00:00Z")) : "",
        mesAno: data ? formatMesAno(data) : "",
      };
    })
    .sort(
      (a, b) =>
        (a.dataIso ?? "9999").localeCompare(b.dataIso ?? "9999") ||
        a.numero - b.numero,
    );
  const { inicial, formal, campos } = dados.roda ?? { campos: [] };
  const antes = inicial && extraiRodaDaVida(campos, inicial.respostas);
  const depois = formal && extraiRodaDaVida(campos, formal.respostas);
  const finais = new Map(
    depois?.quadrantes.flatMap((q) => q.areas).map((a) => [a.id, a.nota]),
  );
  const areas =
    antes?.quadrantes
      .flatMap((q) => q.areas)
      .flatMap((a) => {
        const fim = finais.get(a.id);
        return a.nota != null && fim != null
          ? [{ id: a.id, rotulo: a.label, inicial: a.nota, formal: fim }]
          : [];
      }) ?? [];
  const meses = [encontros[0]?.mesAno, encontros.at(-1)?.mesAno].filter(
    Boolean,
  );
  return {
    nome: dados.resumo.mentoradoNome.trim().split(/\s+/)[0],
    turma,
    periodo: [...new Set(meses)].join(" a "),
    seed: [turma, dados.inicioTurma, encontros[0]?.dataIso].join("/"),
    comecando: encontros.length === 1,
    inicioTurma: civil(dados.inicioTurma),
    encontrosTotal: dados.resumo.total,
    encontrosRealizados: dados.resumo.realizados,
    minutosEmDupla: tempoRegistrado(sessoes),
    conversasEmDupla: conversasRegistradas(sessoes),
    encontros,
    conversas: dados.conversas ?? { assuntos: [], persona: null },
    combinados: dados.combinados.flatMap((c, i) =>
      c.descricao.trim()
        ? [
            {
              id: String(i),
              titulo: c.descricao,
              status:
                c.status === "feito"
                  ? ("feito" as const)
                  : ("em_aberto" as const),
            },
          ]
        : [],
    ),
    roda: areas.length
      ? {
          areas,
          dataInicial: inicial?.respondidoEm
            ? formatMesAno(inicial.respondidoEm)
            : "Primeira roda",
          dataFormal: formal?.respondidoEm
            ? formatMesAno(formal.respondidoEm)
            : "Segunda roda",
        }
      : null,
    atividade,
  };
}
