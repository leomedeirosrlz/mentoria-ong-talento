// Camada de junções/conectores da retrospectiva agregada (T1/D3-D5 do plano
// v7): estágio PURO pós-cenas, sem caller em produção nesta fatia — o wiring
// é da Fatia D. Recebe os capítulos da edição (fontes por jornada, na ordem
// da composição) e devolve um conector por junção com origem biblioteca:{id},
// supressões registradas e dedup contra as cenas.
//
// Mapa junção → situação da biblioteca implementado aqui:
// - abertura (capítulo 0): primeiro-capitulo (:1 com {{periodo}}, senão :2)
// - abertura (capítulo N>1): rematch > retorno > abertura normal
//     · trilha difere da anterior        → rematch:2 (nova trilha)
//     · dupla difere da anterior         → rematch:1
//     · fato pausa:retomada na jornada   → retorno-continuidade
//       (:1 quando a retomada cai dentro da janela que o capítulo narra —
//        a pausa é explícita no recorte; :2 quando o par existe mas a volta
//        anterior ao início da janela — a jornada é a continuidade de um
//        recorte anterior, exatamente a distinção dos gatilhos da biblioteca)
//     · caso contrário                   → abertura-capitulo (:2 com {{periodo}})
//     Nota de alcançabilidade: na composição atual cada capítulo é uma dupla
//     distinta, então rematch sempre vence em N>1; retorno/abertura ficam
//     corretos para quando capítulos agregarem ou repetirem jornada.
// - transicao_blocos: transicao-blocos (:1 com {{tema_principal}}, senão :2)
// - corpo: exatamente um de capitulo-fino (faixa 1-3) ou capitulo-completo
//   (4-8/9+); completo:1 exige {{horas_de_encontro}}, fino:1 exige
//   realizados >= 1. Faixa ausente/zero → junção omitida SEM fallback:
//   capítulo zerado não é material de exibição (mesma régua do G3).
// - fecho: no máximo um. fecho:1 com encontros_realizados >= 1; senão
//   fecho:2 com horas — exceto se capitulo-completo:1 já narrou as horas no
//   corpo (V6-E: repetição conector×conector suprimida, vale para os dois
//   papéis porque ambos narram horas no :1); senão SUPRESSÃO G3, nunca
//   fallback em capítulo zerado.
//
// Fallback neutro: defesa terminal de interpolação — só ocupa junção cuja
// seleção omitiu todas as variantes por falta de slot/fato válido, nunca
// empilha. Na matriz v7 toda junção tem variante terminal sem slot, então o
// caminho natural de omissão não existe hoje; a maquinaria fica para
// bibliotecas futuras com variantes todas dependentes de slot.

import {
  interpolarTextoRetro,
} from "./retrospectiva-engine-copy";
import {
  montarFatosJornada,
  montarSlotsCapitulo,
  type RetroJornadaFonte,
} from "./retrospectiva-engine-fatos";
import {
  BIBLIOTECA_CONECTORES_V7,
  CONECTOR_FALLBACK_NEUTRO,
  conectorBiblioteca,
  type RetroConectorBiblioteca,
  type RetroPapelConector,
  type RetroSituacaoConector,
} from "./retrospectiva-biblioteca-v7";
import type { Trilha } from "./types";

export type RetroJuncao =
  | "abertura"
  | "transicao_blocos"
  | "corpo"
  | "fecho";

export type RetroCapituloConectores = {
  indice: number;
  duplaId: string;
  trilha: Trilha;
  jornadas: readonly RetroJornadaFonte[];
};

export type RetroCenaDedup = {
  cena_id?: string;
  texto: string;
  duplaId?: string | null;
  /** Capítulo da CENA na edição (FD-1): obrigatório porque a supressão
   *  vale para a cena, não para o conector — um verbatim do capítulo 0
   *  suprime a cena igual do capítulo 1 e é ELA que sai da sequência.
   *  Sem este campo o registro herdava o capítulo do conector e o
   *  adaptador nunca encontrava a cena a filtrar. */
  indiceCapitulo: number;
};

export type RetroEntradaConectores = {
  papel: RetroPapelConector;
  capitulos: readonly RetroCapituloConectores[];
  /** Copies já resolvidas das cenas da edição (modelo ou fallback), para o
   *  dedup C2 conector×cena. Quem montar a entrada decide o recorte. */
  cenas?: readonly RetroCenaDedup[];
};

export type RetroConectorPronto = {
  juncao: RetroJuncao;
  indiceCapitulo: number;
  bibliotecaId: string;
  variante: 1 | 2;
  texto: string;
  origem: string;
  fallback: boolean;
};

export type RetroMotivoOmisaoConector =
  | "g3_capitulo_zerado"
  | "sem_densidade"
  | "dedup_conector_horas";

export type RetroConectorOmitido = {
  juncao: RetroJuncao;
  indiceCapitulo: number;
  bibliotecaId?: string;
  motivo: RetroMotivoOmisaoConector;
  detalhe?: string;
};

export type RetroCenaSuprimida = {
  cena_id?: string;
  texto: string;
  duplaId?: string | null;
  indiceCapitulo: number;
  motivo: "dedup_conector_cena";
  conectorId: string;
};

export type RetroResultadoConectores = {
  conectores: RetroConectorPronto[];
  omissoes: RetroConectorOmitido[];
  cenasSuprimidas: RetroCenaSuprimida[];
};

type ResumoCapitulo = {
  realizados: number;
  faixa: "1-3" | "4-8" | "9+" | null;
  pausa: { pausada_em: string; retomada_em: string } | null;
  inicioJanela: string | null;
  slots: Record<string, string>;
};

/** FC-1: as duas pontas da comparação de janela truncadas em DIA UTC. O
 *  ledger é timestamptz absoluto e o início da jornada é date-only; misturar
 *  os dois com meio-dia local invertia a variante quando a retomada caía na
 *  madrugada do mesmo dia do início. Em dia civil a pergunta é a certa:
 *  "a volta aconteceu dentro dos dias que este capítulo narra?" */
function diaUtc(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(
    iso.length === 10 ? `${iso}T00:00:00Z` : iso,
  ).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 86_400_000) : null;
}

function resumoCapitulo(
  capitulo: RetroCapituloConectores,
  papel: RetroPapelConector,
): ResumoCapitulo {
  const slots = montarSlotsCapitulo(capitulo.jornadas, papel);
  let realizados = 0;
  let pausa: ResumoCapitulo["pausa"] = null;
  let inicioJanela: string | null = null;
  for (const jornada of capitulo.jornadas) {
    realizados += jornada.dados.resumo.realizados;
    // FC-2: a janela narrada pelo capítulo começa na jornada mais antiga,
    // não na primeira não-nula do array — em multi-jornada fora de ordem
    // cronológica o primeiro item inverteria a leitura do retorno.
    const inicioJornada =
      jornada.dados.resumo.inicio ?? jornada.dados.encontros[0]?.data ?? null;
    const inicioJornadaDia = diaUtc(inicioJornada);
    const janelaDia = diaUtc(inicioJanela);
    if (
      inicioJornadaDia != null &&
      (janelaDia == null || inicioJornadaDia < janelaDia)
    ) {
      inicioJanela = inicioJornada;
    }
    if (!pausa && jornada.eventosDupla?.length) {
      const { fatos } = montarFatosJornada(jornada, papel);
      for (const item of Object.values(fatos)) {
        if (item.ref === "pausa:retomada" && item.elegivel) {
          pausa = {
            pausada_em: String(item.valores.pausada_em ?? ""),
            retomada_em: String(item.valores.retomada_em ?? ""),
          };
        }
      }
    }
  }
  // FC-3 (débito registrado, remediação é conversa da Fatia E): este banding
  // por capítulo duplica o do fato densidade:faixa emitido por jornada na
  // engine B — os valores coincidem porque a fonte é a mesma, mas são duas
  // implementações das mesmas faixas que podem derivar. Não refatorar sem
  // decidir se o fato vira por-capítulo ou a seleção passa a consumi-lo.
  const faixa =
    realizados >= 9
      ? ("9+" as const)
      : realizados >= 4
        ? ("4-8" as const)
        : realizados >= 1
          ? ("1-3" as const)
          : null;
  return { realizados, faixa, pausa, inicioJanela, slots };
}

/** Textos da biblioteca vêm com {{slot}}; a engine interpola {slot}. */
function normalizarSlotsDuplos(texto: string): string {
  return texto.replace(/\{\{([a-z0-9_]+)\}\}/gi, "{$1}");
}

function interpolarConector(
  item: RetroConectorBiblioteca,
  slots: Record<string, string>,
): { ok: true; texto: string } | { ok: false } {
  const resultado = interpolarTextoRetro(
    normalizarSlotsDuplos(item.texto),
    slots,
  );
  if (!resultado.ok) return { ok: false };
  let texto = resultado.texto;
  // G1: concordância do fecho de contagem — "1 encontro registrado".
  if (
    item.situacao === "fecho-capitulo" &&
    item.variante === 1 &&
    slots.encontros_realizados === "1"
  ) {
    texto = texto.replace("encontros registrados", "encontro registrado");
  }
  return { ok: true, texto };
}

function montarPronto(
  juncao: RetroJuncao,
  indiceCapitulo: number,
  item: RetroConectorBiblioteca,
  texto: string,
  fallback = false,
): RetroConectorPronto {
  return {
    juncao,
    indiceCapitulo,
    bibliotecaId: item.id,
    variante: item.variante,
    texto,
    origem: item.id,
    fallback,
  };
}

function normalizarParaDedup(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?…]+$/u, "")
    .trim();
}

/** Resolve uma junção tentando as variantes na ordem de prioridade dada.
 *  O primeiro item cujo gatilho passa E cuja interpolação valida vence;
 *  variante que omite por slot inválido cai para a próxima. Se nenhuma
 *  resolve, o fallback neutro ocupa a junção (registrado como fallback). */
function resolverJuncao(
  juncao: RetroJuncao,
  indiceCapitulo: number,
  papel: RetroPapelConector,
  candidatos: readonly (RetroConectorBiblioteca | null)[],
  slots: Record<string, string>,
): RetroConectorPronto | null {
  for (const item of candidatos) {
    if (!item) continue;
    const resolvido = interpolarConector(item, slots);
    if (resolvido.ok) {
      return montarPronto(juncao, indiceCapitulo, item, resolvido.texto);
    }
  }
  const neutro = interpolarConector(CONECTOR_FALLBACK_NEUTRO, slots);
  if (neutro.ok) {
    return montarPronto(
      juncao,
      indiceCapitulo,
      CONECTOR_FALLBACK_NEUTRO,
      neutro.texto,
      true,
    );
  }
  return null;
}

function selecionarAbertura(
  capitulo: RetroCapituloConectores,
  anterior: RetroCapituloConectores | null,
  resumo: ResumoCapitulo,
  papel: RetroPapelConector,
): RetroConectorPronto | null {
  const { slots } = resumo;
  const temPeriodo = typeof slots.periodo === "string" && slots.periodo.length > 0;
  if (capitulo.indice === 0) {
    const situacao: RetroSituacaoConector = "primeiro-capitulo";
    return resolverJuncao(
      "abertura",
      capitulo.indice,
      papel,
      temPeriodo
        ? [
            conectorBiblioteca(papel, situacao, 1),
            conectorBiblioteca(papel, situacao, 2),
          ]
        : [conectorBiblioteca(papel, situacao, 2)],
      slots,
    );
  }

  const situacaoRematch: RetroSituacaoConector = "transicao-capitulos-rematch";
  const situacaoRetorno: RetroSituacaoConector = "retorno-continuidade";
  const situacaoAbertura: RetroSituacaoConector = "abertura-capitulo";

  if (anterior && capitulo.trilha !== anterior.trilha) {
    return resolverJuncao(
      "abertura",
      capitulo.indice,
      papel,
      [conectorBiblioteca(papel, situacaoRematch, 2)],
      slots,
    );
  }
  if (anterior && capitulo.duplaId !== anterior.duplaId) {
    return resolverJuncao(
      "abertura",
      capitulo.indice,
      papel,
      [conectorBiblioteca(papel, situacaoRematch, 1)],
      slots,
    );
  }
  if (resumo.pausa) {
    const retomadaDia = diaUtc(resumo.pausa.retomada_em);
    const inicioDia = diaUtc(resumo.inicioJanela);
    const explicitaNoRecorte = inicioDia == null || retomadaDia == null || retomadaDia >= inicioDia;
    return resolverJuncao(
      "abertura",
      capitulo.indice,
      papel,
      [conectorBiblioteca(papel, situacaoRetorno, explicitaNoRecorte ? 1 : 2)],
      slots,
    );
  }
  return resolverJuncao(
    "abertura",
    capitulo.indice,
    papel,
    temPeriodo
      ? [
          conectorBiblioteca(papel, situacaoAbertura, 2),
          conectorBiblioteca(papel, situacaoAbertura, 1),
        ]
      : [conectorBiblioteca(papel, situacaoAbertura, 1)],
    slots,
  );
}

export function selecionarConectoresRetro(
  entrada: RetroEntradaConectores,
): RetroResultadoConectores {
  const conectores: RetroConectorPronto[] = [];
  const omissoes: RetroConectorOmitido[] = [];
  const { papel } = entrada;

  entrada.capitulos.forEach((capitulo, posicao) => {
    const anterior = posicao > 0 ? entrada.capitulos[posicao - 1] : null;
    const resumo = resumoCapitulo(capitulo, papel);
    const { slots } = resumo;

    const abertura = selecionarAbertura(capitulo, anterior, resumo, papel);
    if (abertura) conectores.push(abertura);

    const temTema =
      typeof slots.tema_principal === "string" && slots.tema_principal.length > 0;
    const transicao = resolverJuncao(
      "transicao_blocos",
      capitulo.indice,
      papel,
      temTema
        ? [
            conectorBiblioteca(papel, "transicao-blocos", 1),
            conectorBiblioteca(papel, "transicao-blocos", 2),
          ]
        : [conectorBiblioteca(papel, "transicao-blocos", 2)],
      slots,
    );
    if (transicao) conectores.push(transicao);

    let corpo: RetroConectorPronto | null = null;
    if (resumo.faixa === "1-3") {
      corpo = resolverJuncao(
        "corpo",
        capitulo.indice,
        papel,
        resumo.realizados >= 1
          ? [
              conectorBiblioteca(papel, "capitulo-fino", 1),
              conectorBiblioteca(papel, "capitulo-fino", 2),
            ]
          : [conectorBiblioteca(papel, "capitulo-fino", 2)],
        slots,
      );
    } else if (resumo.faixa === "4-8" || resumo.faixa === "9+") {
      const temHoras =
        typeof slots.horas_de_encontro === "string" &&
        slots.horas_de_encontro.length > 0;
      corpo = resolverJuncao(
        "corpo",
        capitulo.indice,
        papel,
        temHoras
          ? [
              conectorBiblioteca(papel, "capitulo-completo", 1),
              conectorBiblioteca(papel, "capitulo-completo", 2),
            ]
          : [conectorBiblioteca(papel, "capitulo-completo", 2)],
        slots,
      );
    } else {
      omissoes.push({
        juncao: "corpo",
        indiceCapitulo: capitulo.indice,
        motivo: "sem_densidade",
        detalhe: "capítulo sem realizados — mesma régua do G3, sem fallback",
      });
    }
    if (corpo) conectores.push(corpo);

    // fecho: no máximo um por capítulo. G3: contagem zero sem horas é
    // supressão, nunca fallback. V6-E: horas já narradas no corpo pelo
    // completo:1 suprimem o fecho:2 mesmo quando ele seria o escolhido.
    const temContagem =
      typeof slots.encontros_realizados === "string" &&
      slots.encontros_realizados.length > 0;
    const temHoras =
      typeof slots.horas_de_encontro === "string" &&
      slots.horas_de_encontro.length > 0;
    if (temContagem && resumo.realizados >= 1) {
      const fecho = resolverJuncao(
        "fecho",
        capitulo.indice,
        papel,
        [conectorBiblioteca(papel, "fecho-capitulo", 1)],
        slots,
      );
      if (fecho) conectores.push(fecho);
    } else if (temHoras) {
      const horasJaNarradas =
        corpo?.bibliotecaId === `biblioteca:${papel}:capitulo-completo:1`;
      if (horasJaNarradas) {
        omissoes.push({
          juncao: "fecho",
          indiceCapitulo: capitulo.indice,
          bibliotecaId: `biblioteca:${papel}:fecho-capitulo:2`,
          motivo: "dedup_conector_horas",
          detalhe: "horas já narradas no corpo por capitulo-completo:1",
        });
      } else {
        const fecho = resolverJuncao(
          "fecho",
          capitulo.indice,
          papel,
          [conectorBiblioteca(papel, "fecho-capitulo", 2)],
          slots,
        );
        if (fecho) conectores.push(fecho);
      }
    } else {
      omissoes.push({
        juncao: "fecho",
        indiceCapitulo: capitulo.indice,
        motivo: "g3_capitulo_zerado",
        detalhe: "sem contagem validada e sem horas — nenhum conector na junção",
      });
    }
  });

  const cenasSuprimidas = deduplicarCenas(conectores, entrada.cenas);
  return { conectores, omissoes, cenasSuprimidas };
}

export function deduplicarCenas(
  conectores: readonly RetroConectorPronto[],
  cenas: readonly RetroCenaDedup[] = [],
): RetroCenaSuprimida[] {
  const cenasSuprimidas: RetroCenaSuprimida[] = [];
  // C2: conector×cena — texto normalizado igual suprime a ocorrência da
  // CENA (o conector fica). Comparação na edição inteira: um verbatim é
  // verbatim em qualquer capítulo.
  if (cenas.length) {
    const vistos = new Set<string>();
    for (const conector of conectores) {
      vistos.add(normalizarParaDedup(conector.texto));
    }
    for (const cena of cenas) {
      const chave = normalizarParaDedup(cena.texto);
      if (!chave) continue;
      if (vistos.has(chave)) {
        const conector = conectores.find(
          (item) => normalizarParaDedup(item.texto) === chave,
        );
        cenasSuprimidas.push({
          cena_id: cena.cena_id,
          texto: cena.texto,
          duplaId: cena.duplaId ?? null,
          // FD-1: o capítulo registrado é o da CENA suprimida — é a
          // identidade que o adaptador usa para filtrar. Gravar o do
          // conector (bug original) deixava a cena cross-capítulo viva
          // na sequência: verbatim narrado duas vezes na mesma edição.
          indiceCapitulo: cena.indiceCapitulo,
          motivo: "dedup_conector_cena",
          conectorId: conector?.bibliotecaId ?? "",
        });
      }
    }
  }

  return cenasSuprimidas;
}

export { BIBLIOTECA_CONECTORES_V7 };
