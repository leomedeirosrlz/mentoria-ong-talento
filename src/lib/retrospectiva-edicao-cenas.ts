// Adaptador da edição composta para a sequência renderizável (D6/Fatia D):
// EdicaoRetrospectiva + copy por capítulo + conectores selecionados ->
// CenaSpec[]. O nome CenaSpec vem do plano — o player interativo de hoje não
// consome um tipo de sequência, então este é o contrato novo e aditivo que a
// superfície da edição agregada renderiza.
//
// Decisões de ordem (v1, documentadas — qualquer mudança editorial passa por
// aqui, nunca pelo JSX):
// - por capítulo, na ordem da composição: capa do capítulo, conector de
//   abertura (J0/J1), copy de abertura, totais (numeros/trilha), copy de
//   totais, conector de corpo (J4, colado na densidade), conector de
//   transição (J3, na costura totais->assuntos como manda o mapa), copy de
//   conversa, momentos de conteúdo, copy restante, conector de fecho (J5)
//   e momento final do capítulo;
// - cenas suprimidas pelo dedup C2 NUNCA entram — o conector fica no lugar;
// - a edição fecha com o cartão projetado (guarda S1 abaixo).
//
// FD-0 (registro deliberado, review D): J4 (corpo) ancora ANTES de J3
// (transição) nesta sequência, divergindo da letra antiga do mapa D3 do
// plano. É intencional: J3 costura totais->assuntos — ele apresenta o bloco
// de conversa que vem depois — enquanto J4 cola na densidade dos totais.
// Zero mudança de ordem na Fatia E; se o lead reconciliar o mapa de outra
// forma, a mudança editorial acontece aqui e nos testes de âncora juntos.
//
// Guarda S1 do cartão: a projeção é tipo-nível. No recorte mentor o payload
// NÃO tem a chave `jornadas` (contagem de duplas/jornadas é da edição, não
// do cartaz) nem nome de jovem em campo nenhum — `nome` é null por tipagem,
// não por convenção. Nada de string-contains em JSX: quem omitir é o tipo.

import { apurarCapitulo, narrarCapitulo, resumirCartaz } from "./retrospectiva-roteiro";
import type { EdicaoRetrospectiva } from "./retrospectiva-edicao";
import {
  processarCopyRetrospectiva,
  type RetroCenaPronta,
  type RetroOmissao,
} from "./retrospectiva-engine-copy";
import {
  calcularFontesHash,
  montarEntradaEdicao,
  montarSlotsCapitulo,
  type RetroCenaId,
  type RetroEntradaEdicao,
  type RetroJornadaFonte,
} from "./retrospectiva-engine-fatos";
import {
  deduplicarCenas,
  selecionarConectoresRetro,
  type RetroConectorOmitido,
  type RetroConectorPronto,
  type RetroJuncao,
  type RetroResultadoConectores,
} from "./retrospectiva-conectores";
import type {
  RetroMomento,
  TipoMomento,
} from "./retrospectiva-momentos";
import type { RetroCarga } from "./retrospectiva-carga";
import {
  aplicarDestaquesNaEdicao,
  fatosCobertosPorDestaques,
} from "./retrospectiva-destaques";
import type { Trilha } from "./types";

export type CenaSpecMomento = {
  tipo: "momento";
  chave: string;
  indiceCapitulo: number;
  tipoMomento: TipoMomento;
  momento: RetroMomento;
};

export type CenaSpecConector = {
  tipo: "conector";
  chave: string;
  indiceCapitulo: number;
  juncao: RetroJuncao;
  bibliotecaId: string;
  texto: string;
};

export type CenaSpecCopy = {
  tipo: "copy";
  chave: string;
  indiceCapitulo: number;
  cenaId: RetroCenaId;
  texto: string;
  fatoOrigem: string;
};

/** Projeção do cartão final da edição agregada. Os campos comuns são os
 *  totais da edição; a variante mentor é estruturalmente menor — sem
 *  `jornadas` e sem nome — porque o cartaz dele nunca expõe escala de
 *  mentorias nem identidade de jovem (S1). */
export type CartaoEdicaoBase = {
  realizados: number;
  encontrosDpp: number;
  sessoesEspecialista: number;
  periodo: { inicio: string | null; fim: string | null; parcial?: boolean };
  fase: string;
  rotuloFase: string | null;
};

export type CartaoEdicaoJovem = CartaoEdicaoBase & {
  papel: "jovem";
  nome: string | null;
  jornadas: number;
};

export type CartaoEdicaoMentor = CartaoEdicaoBase & {
  papel: "mentor";
  nome: null;
};

export type CartaoEdicao = CartaoEdicaoJovem | CartaoEdicaoMentor;

export type CenaSpecCard = {
  tipo: "card";
  chave: string;
  indiceCapitulo: null;
  payload: CartaoEdicao;
};

export type CenaSpec =
  | CenaSpecMomento
  | CenaSpecConector
  | CenaSpecCopy
  | CenaSpecCard;

export type CopyDoCapitulo = {
  indiceCapitulo: number;
  duplaId: string;
  cenas: RetroCenaPronta[];
  omissoes: RetroOmissao[];
};

/** Só a copy validada do modelo pode complementar o roteiro.
 *  A resposta de segurança serve ao diagnóstico, nunca à publicação. */
export function montarCopyDosCapitulos(
  capitulos: readonly {
    indice: number;
    duplaId: string;
    jornadas: readonly RetroJornadaFonte[];
  }[],
  papel: "jovem" | "mentor",
  rawPorCapitulo?: readonly string[],
  /** Cenas que o raw pretende cobrir; sem isso, as demais viram omissões. */
  cenaIds?: readonly RetroCenaId[],
): CopyDoCapitulo[] {
  return capitulos.map((capitulo, posicao) => {
    const raw = rawPorCapitulo?.[posicao];
    if (!raw?.trim()) {
      return { indiceCapitulo: capitulo.indice, duplaId: capitulo.duplaId, cenas: [], omissoes: [] };
    }
    const entrada = montarEntradaEdicao({
      leitor: { profile_id: `edicao-capitulo-${capitulo.indice}`, papel },
      jornadas: capitulo.jornadas,
    });
    const resultado = processarCopyRetrospectiva(
      raw,
      entrada,
      cenaIds ? { cenaIds: [...cenaIds] } : undefined,
    );
    return {
      indiceCapitulo: capitulo.indice,
      duplaId: capitulo.duplaId,
      cenas: resultado.cenas.filter(c => c.origem === "modelo"),
      omissoes: resultado.omissoes,
    };
  });
}

/** Projeta o cartão final da edição com a guarda S1 no tipo. */
export function projetarCartaoEdicao(
  edicao: EdicaoRetrospectiva,
  papel: "jovem" | "mentor",
): CartaoEdicao {
  const base: CartaoEdicaoBase = {
    realizados: edicao.totais.realizados,
    encontrosDpp: edicao.totais.encontrosDpp,
    sessoesEspecialista: edicao.totais.sessoesEspecialista,
    periodo: edicao.periodo,
    fase: edicao.fase,
    rotuloFase: edicao.subtituloFase,
  };
  if (papel === "mentor") {
    // S1: sem `jornadas` e sem nome de jovem — o tipo nem declara a chave.
    return { ...base, papel: "mentor", nome: null };
  }
  const capa = edicao.jornadas[0]?.momentos.find(
    (momento) => momento.tipo === "capa",
  );
  return {
    ...base,
    papel: "jovem",
    nome: capa && capa.tipo === "capa" ? capa.jovem : null,
    jornadas: edicao.totais.jornadas,
  };
}

const ORDEM_COPY_PRE_TOTAIS: readonly RetroCenaId[] = [
  "abertura",
  "primeira_conversa",
];
const ORDEM_COPY_TOTAIS: readonly RetroCenaId[] = [
  "intervalo",
  "encontros_horas",
];
const ORDEM_COPY_CONVERSA: readonly RetroCenaId[] = ["assuntos", "perfil"];
const ORDEM_COPY_FECHO: readonly RetroCenaId[] = [
  "combinados",
  "liza",
  "roda",
];
const ORDEM_MOMENTOS_TOTAIS: readonly TipoMomento[] = ["numeros", "trilha", "horas"];
const ORDEM_MOMENTOS_CONTEUDO: readonly TipoMomento[] = [
  "assuntos",
  "persona",
  "sentimentos",
  "registros",
  "competencias",
  "roda",
  "plano",
  "combinados",
];

function copyOrdenada(
  cenas: readonly RetroCenaPronta[],
  ordem: readonly RetroCenaId[],
): RetroCenaPronta[] {
  return ordem.flatMap((cenaId) => {
    const cena = cenas.find((item) => item.cena_id === cenaId);
    return cena ? [cena] : [];
  });
}

// Só a lista de realizados tem a cronologia inteira. Confere números
// e datas contra ela sem reintroduzir no player notas ou avaliações privadas.
function fatosDaEdicao(edicao: EdicaoRetrospectiva) {
  return edicao.jornadas.map(bloco => {
    const momentos = bloco.momentos.map((m): RetroMomento => {
      if (m.tipo !== "trilha") return m;
      const porNumero = new Map(m.encontros.map(e => [e.numero, e]));
      const encontros = bloco.dados.encontros.map(({ numero, data }) => ({
        numero, data,
        tema: porNumero.get(numero)?.tema ?? null,
        avaliacao: porNumero.get(numero)?.avaliacao ?? null,
      }));
      return { ...m, encontros };
    });
    return apurarCapitulo(momentos);
  });
}

/** Monta a sequência renderizável da edição: momentos da composição,
 *  conectores nas junções e copy processada, com as cenas suprimidas pelo
 *  dedup fora. Um item por posição, chaves estáveis por capítulo. */
export function adaptarEdicaoParaCenas(
  edicao: EdicaoRetrospectiva,
  copyPorCapitulo: readonly CopyDoCapitulo[],
  conectores: RetroResultadoConectores,
  papel: "jovem" | "mentor",
  fatos = fatosDaEdicao(edicao),
): CenaSpec[] {
  const sequencia: CenaSpec[] = [];
  const suprimidas = new Set(
    conectores.cenasSuprimidas.map(
      (cena) => `${cena.indiceCapitulo}:${cena.cena_id ?? ""}:${cena.texto}`,
    ),
  );
  const foiSuprimida = (indiceCapitulo: number, cena: RetroCenaPronta) =>
    suprimidas.has(`${indiceCapitulo}:${cena.cena_id}:${cena.texto}`);

  const conectorEm = (indiceCapitulo: number, juncao: RetroJuncao) =>
    conectores.conectores.find(
      (item) => item.indiceCapitulo === indiceCapitulo && item.juncao === juncao,
    ) ?? null;

  const empurrarConector = (
    conector: RetroConectorPronto | null,
  ) => {
    if (!conector) return;
    sequencia.push({
      tipo: "conector",
      chave: `conector:${conector.indiceCapitulo}:${conector.juncao}`,
      indiceCapitulo: conector.indiceCapitulo,
      juncao: conector.juncao,
      bibliotecaId: conector.bibliotecaId,
      texto: conector.texto,
    });
  };

  const empurrarCopy = (
    indiceCapitulo: number,
    cenas: readonly RetroCenaPronta[],
  ) => {
    for (const cena of cenas) {
      if (cena.origem === "fallback" || foiSuprimida(indiceCapitulo, cena)) continue;
      sequencia.push({
        tipo: "copy",
        chave: `copy:${indiceCapitulo}:${cena.cena_id}`,
        indiceCapitulo,
        cenaId: cena.cena_id,
        texto: cena.texto,
        fatoOrigem: cena.fato_origem,
      });
    }
  };

  const empurrarMomento = (
    indiceCapitulo: number,
    momento: RetroMomento,
    posicao: number,
  ) => {
    sequencia.push({
      tipo: "momento",
      chave: `momento:${indiceCapitulo}:${momento.tipo}:${posicao}`,
      indiceCapitulo,
      tipoMomento: momento.tipo,
      momento,
    });
  };

  edicao.jornadas.forEach((bloco, indiceCapitulo) => {
    const copy = copyPorCapitulo.find(
      (item) => item.indiceCapitulo === indiceCapitulo,
    );
    const cenas = copy?.cenas ?? [];
    const momentos = fatos[indiceCapitulo].cenas;
    const momentoDe = (tipo: TipoMomento) =>
      momentos.filter((momento) => momento.tipo === tipo);

    momentoDe("capa").forEach((momento, posicao) =>
      empurrarMomento(indiceCapitulo, momento, posicao),
    );
    empurrarConector(conectorEm(indiceCapitulo, "abertura"));
    empurrarCopy(indiceCapitulo, copyOrdenada(cenas, ORDEM_COPY_PRE_TOTAIS));
    for (const tipo of ORDEM_MOMENTOS_TOTAIS) {
      momentoDe(tipo).forEach((momento, posicao) =>
        empurrarMomento(indiceCapitulo, momento, posicao),
      );
    }
    empurrarCopy(indiceCapitulo, copyOrdenada(cenas, ORDEM_COPY_TOTAIS));
    empurrarConector(conectorEm(indiceCapitulo, "corpo"));
    empurrarConector(conectorEm(indiceCapitulo, "transicao_blocos"));
    empurrarCopy(indiceCapitulo, copyOrdenada(cenas, ORDEM_COPY_CONVERSA));
    for (const tipo of ORDEM_MOMENTOS_CONTEUDO) {
      momentoDe(tipo).forEach((momento, posicao) =>
        empurrarMomento(indiceCapitulo, momento, posicao),
      );
    }
    empurrarCopy(indiceCapitulo, copyOrdenada(cenas, ORDEM_COPY_FECHO));
    empurrarConector(conectorEm(indiceCapitulo, "fecho"));
    momentoDe("final").forEach((momento, posicao) =>
      empurrarMomento(indiceCapitulo, momento, posicao),
    );
  });

  sequencia.push({
    tipo: "card",
    chave: "card:final",
    indiceCapitulo: null,
    payload: resumirCartaz(projetarCartaoEdicao(edicao, papel), fatos),
  });
  return sequencia;
}

export type SequenciaEdicao = {
  cenas: CenaSpec[];
  copyPorCapitulo: CopyDoCapitulo[];
  conectores: RetroConectorPronto[];
  omissoesConectores: RetroConectorOmitido[];
  cenasSuprimidas: RetroResultadoConectores["cenasSuprimidas"];
};

/** Projeção da jornada da carga para a fonte factual da engine (FD-3):
 *  TUDO que a fonte sabe consumir atravessa aqui — minutos, atividade,
 *  detalhe de avaliações, visão e turma — porque os fatos tempo:total,
 *  atividade:*, liza:mensagens e avaliacao:resumo detalhado não existem
 *  sem este repasse. Os campos são opcionais de ponta a ponta: ausência
 *  degrada para fato não emitido, o desenho da engine. */
function fonteDaJornadaCarga(
  jornada: RetroCarga["jornadas"][number],
): RetroJornadaFonte {
  return {
    duplaId: jornada.duplaId,
    dados: jornada.dados,
    eventosDupla: jornada.eventosDupla,
    minutosEmDupla: jornada.minutosEmDupla ?? null,
    conversasEmDupla: jornada.conversasEmDupla ?? null,
    atividade: jornada.atividade ?? null,
    avaliacoes: jornada.avaliacoes ?? [],
    visao: jornada.visao ?? null,
    turma: jornada.turma ?? null,
  };
}

/** Entrada factual da EDIÇÃO inteira montada da carga — é aqui que
 *  edicao_key/fontes_hash nascem com o leitor real. O dry-run (E2) usa
 *  para o detector de mudança; a copy por capítulo monta entradas menores
 *  por capítulo no caminho dela.
 *
 *  Multi-jornada: a engine zera a elegibilidade da entrada inteira
 *  (`multi_jornada_pendente`) — correto para uma narrativa única, mas
 *  fatal para o snapshot/hash do lote, que viraria constante e nunca
 *  detectaria encontro novo. Aqui a entrada é composta POR CAPÍTULO
 *  (uma jornada por chamada, como a copy) e mesclada: fatos elegíveis
 *  com a origem de cada capítulo, hash recalculado sobre o conjunto.
 *  Uma jornada só segue o caminho direto, sem mescla. */
export function montarEntradaDaCarga(
  carga: RetroCarga,
  geradoEm?: string,
): RetroEntradaEdicao {
  const leitor = {
    profile_id: carga.leitorId,
    papel: (carga.papel === "mentor" ? "mentor" : "jovem") as "mentor" | "jovem",
  };
  const fontes = carga.jornadas.map(fonteDaJornadaCarga);
  if (fontes.length <= 1) {
    return montarEntradaEdicao({
      profileId: carga.leitorId,
      leitor,
      jornadas: fontes,
      ...(geradoEm ? { geradoEm } : {}),
    });
  }
  const entradas = fontes.map((fonte) =>
    montarEntradaEdicao({
      profileId: carga.leitorId,
      leitor,
      jornadas: [fonte],
      ...(geradoEm ? { geradoEm } : {}),
    }),
  );
  const fatos: RetroEntradaEdicao["fatos"] = {};
  const slots_locais: Record<string, string> = {};
  entradas.forEach((entrada, indice) => {
    for (const [chave, fato] of Object.entries(entrada.fatos)) {
      let destino = chave;
      if (fatos[destino] && fatos[destino].dupla_id !== fato.dupla_id) {
        destino = `${fato.ref}@${fato.dupla_id}`;
      }
      let n = 2;
      while (fatos[destino]) {
        destino = `${fato.ref}@${fato.dupla_id}:${n}`;
        n += 1;
      }
      fatos[destino] = fato;
    }
    for (const [chave, valor] of Object.entries(entrada.slots_locais)) {
      slots_locais[`${indice}:${chave}`] = valor;
    }
  });
  const base = entradas[0];
  return {
    ...base,
    jornadas: entradas.flatMap((entrada) => entrada.jornadas),
    fatos,
    slots_locais,
    fontes_hash: calcularFontesHash(fatos, slots_locais),
  };
}

/** Estágio único da carga pronta à sequência renderizável: copy por
 *  capítulo, seleção de conectores da edição (com dedup contra as cenas) e
 *  adaptador. Puro — quem chama decide flag, superfície e fallback. */
export function montarSequenciaDaEdicao(
  carga: RetroCarga,
  opts?: { rawPorCapitulo?: readonly string[]; cenaIds?: readonly RetroCenaId[] },
): SequenciaEdicao {
  const papel = carga.papel === "mentor" ? "mentor" : "jovem";
  // Spec 034: os destaques entram nos capítulos antes de a fala ser escrita,
  // para o roteiro não repetir um fato que já tem tela própria.
  const edicao = aplicarDestaquesNaEdicao(carga.edicao, carga.jornadas);
  const capitulos = edicao.jornadas.map((bloco, indice) => {
    const fonte =
      carga.jornadas.find((jornada) => jornada.duplaId === bloco.duplaId);
    return {
      indice,
      duplaId: bloco.duplaId,
      trilha: bloco.trilha as Trilha,
      jornadas: fonte ? [fonteDaJornadaCarga(fonte)] : [],
    };
  });

  const copyPorCapitulo = montarCopyDosCapitulos(
    capitulos, papel, opts?.rawPorCapitulo, opts?.cenaIds,
  );
  // A seleção v7 conhece as pausas do histórico e a elegibilidade dos temas.
  // O roteiro decide o que vira fala, inclusive quando só há datas.
  const selecao = selecionarConectoresRetro({ papel, capitulos });
  const fatos = fatosDaEdicao(edicao);
  const usadas = new Set<string>();
  // A história junta os assuntos de todas as etapas numa tela só: com ela,
  // nenhuma etapa repete o assunto que mais voltou numa fala da Liza.
  const temaCoberto = edicao.jornadas.some(
    (bloco) => fatosCobertosPorDestaques(bloco.momentos).tema,
  );
  const conectores = capitulos.flatMap((capitulo, i) => {
    const slots = montarSlotsCapitulo(capitulo.jornadas, papel);
    const ancoras = selecao.conectores.filter(c => c.indiceCapitulo === i);
    const retomada = ancoras.some(c => c.bibliotecaId.endsWith(":retorno-continuidade:1"));
    const cobertos = fatosCobertosPorDestaques(
      edicao.jornadas[i].momentos,
      edicao.jornadas.map((b) => b.momentos),
    );
    const tema = !temaCoberto &&
      ancoras.some(c => c.juncao === "transicao_blocos" && c.variante === 1)
      ? slots.tema_principal : undefined;
    return narrarCapitulo(
      fatos[i], papel, i, i === capitulos.length - 1,
      cobertos.horas ? undefined : slots.horas_de_encontro, tema, retomada,
      fatos.slice(0, i), usadas,
    );
  });
  const cenasSuprimidas = deduplicarCenas(conectores, copyPorCapitulo.flatMap(
    ({ indiceCapitulo, duplaId, cenas }) => cenas.map(({ cena_id, texto }) => ({
      indiceCapitulo, duplaId, cena_id, texto,
    })),
  ));
  const omissoesConectores: RetroConectorOmitido[] = selecao.conectores
    .filter(c => !conectores.some(n => n.indiceCapitulo === c.indiceCapitulo && n.juncao === c.juncao))
    .map(({ indiceCapitulo, juncao }) => ({ indiceCapitulo, juncao, motivo: "sem_densidade" }));
  const cenas = adaptarEdicaoParaCenas(
    edicao, copyPorCapitulo,
    { conectores, omissoes: omissoesConectores, cenasSuprimidas }, papel, fatos,
  );
  return { cenas, copyPorCapitulo, conectores, omissoesConectores, cenasSuprimidas };
}
