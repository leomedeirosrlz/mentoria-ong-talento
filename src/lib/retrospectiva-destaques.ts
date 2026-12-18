import type { DadosRetrospectiva } from "./retrospectiva";
import type { EdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroMomento } from "./retrospectiva-momentos";
import { diaCivil } from "./retrospectiva-roteiro";

// Spec 034: motor de destaques da edição agregada. Cada destaque nasce de
// um fato que a carga do leitor já trouxe sob a RLS dele e só existe quando
// os dados sustentam a tela. Abaixo do limiar, não há tela nem placeholder.
// Puro e determinístico: a leitura viva recalcula a cada visita.

export const LIMIARES_DESTAQUES = {
  /** Horas só com a duração de todas as sessões do capítulo registrada. */
  minutosHoras: 1,
  /** Um assunto só vira destaque com dois encontros, ou com dois assuntos. */
  encontrosPorAssunto: 2,
} as const;

/** Tipos de momento que só o motor produz. */
export const TIPOS_DESTAQUE = ["horas", "assuntos", "persona"] as const;
export type TipoDestaque = (typeof TIPOS_DESTAQUE)[number];

export type FonteDestaques = {
  dados: DadosRetrospectiva;
  /** Soma de duracao_min das sessões; null quando alguma não tem duração. */
  minutosEmDupla?: number | null;
  /** Conversas realizadas, com a sessão combinada contada uma vez. */
  conversasEmDupla?: number | null;
};

export type DestaquesDoCapitulo = {
  inicioTurma: string | null;
  momentos: Extract<RetroMomento, { tipo: TipoDestaque }>[];
};

export function destaquesDoCapitulo(fonte: FonteDestaques): DestaquesDoCapitulo {
  const { dados } = fonte;
  const sessao = dados.resumo.trilha === "especialista";
  const encontros = dados.encontros;
  const realizados = Math.max(dados.resumo.realizados, encontros.length);
  const momentos: DestaquesDoCapitulo["momentos"] = [];

  const minutos = fonte.minutosEmDupla;
  if (
    minutos != null &&
    Number.isFinite(minutos) &&
    minutos >= LIMIARES_DESTAQUES.minutosHoras &&
    realizados > 0
  ) {
    const conversas = fonte.conversasEmDupla;
    momentos.push({
      tipo: "horas",
      minutos: Math.round(minutos),
      encontros: realizados,
      ...(conversas && conversas > 0 ? { conversas } : {}),
      sessao,
    });
  }

  // Assuntos e apelido falam da dupla de mentoria; a trilha especialista
  // é uma conversa de área, com outra pessoa a cada sessão.
  if (!sessao) {
    const porNumero = new Map(encontros.map((e) => [e.numero, e]));
    const lista = (dados.conversas?.assuntos ?? [])
      .map((a) => ({ ...a, numeros: a.numeros.filter((n) => porNumero.has(n)) }))
      .map((a) => ({ ...a, encontros: a.numeros.length }))
      .filter((a) => a.encontros > 0)
      .sort((a, b) => b.encontros - a.encontros);
    const citados = [...new Set(lista.flatMap((a) => a.numeros))].sort((a, b) => a - b);
    // Dois assuntos num encontro só ainda é um encontro: a tela precisa de
    // pelo menos dois encontros para ter o que mostrar (SC-001).
    const sustenta =
      citados.length >= LIMIARES_DESTAQUES.encontrosPorAssunto &&
      (lista.length >= 2 ||
        (lista[0]?.encontros ?? 0) >= LIMIARES_DESTAQUES.encontrosPorAssunto);
    if (sustenta) {
      momentos.push({
        tipo: "assuntos",
        lista: lista.map(({ id, tema, encontros, numeros }) => ({
          id,
          tema,
          encontros,
          numeros: [...numeros].sort((a, b) => a - b),
        })),
        // O mapa e a frase "X dos Y encontros" precisam de TODO encontro
        // realizado como denominador; só as categorias citadas entram na
        // lista de assuntos e recebem pastilha.
        encontros: [...encontros]
          .sort((a, b) => a.numero - b.numero)
          .map((e) => ({
            numero: e.numero,
            data: diaCivil(e.data),
            tema: e.tema?.trim() || null,
          })),
      });
      const persona = dados.conversas?.persona;
      if (persona)
        momentos.push({ tipo: "persona", ...persona, origem: "regra" });
    }
  }

  return { inicioTurma: sessao ? null : inicioDaTurma(dados), momentos };
}

/** Até quantos dias antes da abertura da turma uma primeira conversa ainda
 *  é "vocês começaram antes da turma". Mais longe que isso, a dupla veio de
 *  outra edição e a data da turma não conta a história dela. */
const ANTES_DA_TURMA_DIAS = 30;

/** O início da turma conta a história quando vem antes do primeiro encontro,
 *  no mesmo dia ("vocês começaram junto com a turma") ou pouco depois dele
 *  ("vocês começaram antes mesmo da turma"). */
function inicioDaTurma(dados: DadosRetrospectiva): string | null {
  const turma = diaCivil(dados.inicioTurma ?? null);
  const primeiro = dados.encontros
    .flatMap((e) => {
      const dia = diaCivil(e.data);
      return dia ? [dia] : [];
    })
    .sort()[0];
  if (!turma || !primeiro) return null;
  if (turma <= primeiro) return turma;
  const antes = (Date.parse(`${turma}T12:00:00Z`) - Date.parse(`${primeiro}T12:00:00Z`)) / 86_400_000;
  return antes <= ANTES_DA_TURMA_DIAS ? turma : null;
}

/** Aplica os destaques a cada capítulo da edição. Idempotente: destaques
 *  anteriores do mesmo tipo são substituídos, nunca duplicados. */
export function aplicarDestaquesNaEdicao(
  edicao: EdicaoRetrospectiva,
  fontes: readonly (FonteDestaques & { duplaId: string })[],
): EdicaoRetrospectiva {
  const ehDestaque = (m: RetroMomento) =>
    (TIPOS_DESTAQUE as readonly string[]).includes(m.tipo);
  return {
    ...edicao,
    jornadas: edicao.jornadas.map((bloco) => {
      const fonte = fontes.find((f) => f.duplaId === bloco.duplaId) ?? {
        dados: bloco.dados,
      };
      const { inicioTurma, momentos } = destaquesDoCapitulo(fonte);
      return {
        ...bloco,
        momentos: [
          ...bloco.momentos
            .filter((m) => !ehDestaque(m))
            .map((m) => (m.tipo === "capa" ? { ...m, inicioTurma } : m)),
          ...momentos,
        ],
      };
    }),
  };
}

/** Os fatos que cada destaque já mostra numa tela própria: a fala da Liza
 *  sobre o mesmo fato sai do roteiro (cada fato alimenta uma tela só). */
export function fatosCobertosPorDestaques(
  momentos: readonly RetroMomento[],
  /** Momentos de todos os capítulos: as horas de uma etapa só saem da fala
   *  quando entram na soma da edição, que é a tela que a pessoa vê. */
  edicao?: readonly (readonly RetroMomento[])[],
) {
  const capitulo = capituloDeHoras(momentos);
  const naSoma = edicao
    ? trilhasComHorasCompletas(edicao.map(capituloDeHoras)).includes(capitulo.trilha)
    : true;
  return {
    horas: naSoma && momentos.some((m) => m.tipo === "horas"),
    tema: momentos.some((m) => m.tipo === "assuntos" || m.tipo === "persona"),
  };
}

export type EscopoHoras = "mentoria" | "especialista" | "programa";
export type HorasDaEdicao = { minutos: number; encontros: number; escopo: EscopoHoras };

/** Soma as horas da edição sem estimar: uma trilha só entra quando todos os
 *  capítulos dela com encontros têm a duração registrada. O escopo diz de
 *  que conversas é a soma; "programa" quando todas entraram. */
type CapituloHoras = {
  trilha: "dpp" | "especialista";
  realizados: number;
  horas: { minutos: number; encontros: number } | null;
};

/** As trilhas em que todo capítulo com encontros tem a duração registrada. */
export function trilhasComHorasCompletas(capitulos: readonly CapituloHoras[]) {
  const comEncontros = capitulos.filter((c) => c.realizados > 0);
  return (["dpp", "especialista"] as const).filter((trilha) => {
    const daTrilha = comEncontros.filter((c) => c.trilha === trilha);
    return daTrilha.length > 0 && daTrilha.every((c) => c.horas);
  });
}

/** O mesmo recorte que a tela agregada usa, lido dos momentos de um capítulo. */
export function capituloDeHoras(momentos: readonly RetroMomento[]): CapituloHoras {
  let trilha: CapituloHoras["trilha"] = "dpp";
  let realizados: number | null = null;
  let encontrosDaTrilha = 0;
  let horas: CapituloHoras["horas"] = null;
  for (const m of momentos) {
    if (m.tipo === "capa" && m.trilha === "especialista") trilha = "especialista";
    if (m.tipo === "numeros") realizados = m.realizados;
    if (m.tipo === "trilha") encontrosDaTrilha = m.encontros.length;
    if (m.tipo === "horas") horas = { minutos: m.minutos, encontros: m.encontros };
  }
  return { trilha, realizados: realizados ?? encontrosDaTrilha, horas };
}

export function horasDaEdicao(capitulos: readonly CapituloHoras[]): HorasDaEdicao | null {
  const comEncontros = capitulos.filter((c) => c.realizados > 0);
  const completas = trilhasComHorasCompletas(capitulos);
  if (!completas.length) return null;
  const somadas = comEncontros.filter((c) => completas.includes(c.trilha));
  const minutos = somadas.reduce((n, c) => n + (c.horas?.minutos ?? 0), 0);
  if (minutos < 1) return null;
  const todas = somadas.length === comEncontros.length;
  return {
    minutos,
    encontros: somadas.reduce((n, c) => n + (c.horas?.encontros ?? 0), 0),
    escopo: todas ? "programa" : completas[0] === "dpp" ? "mentoria" : "especialista",
  };
}
