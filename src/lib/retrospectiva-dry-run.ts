// Batch dry-run da retrospectiva agregada (Fatia E2): serviço PURO e
// read-only — nenhuma escrita em banco, nenhuma migration, nenhuma fila.
// Recebe pares (pessoaId, papel) com as fontes JÁ carregadas pelo caller
// (banco em staging/seed, fixtures em teste) e devolve um rascunho em
// memória por edição: edicao_key/fontes_hash como detector de mudança,
// sequência final com origem biblioteca:{id}, supressões/omissões
// registradas e checklist auditável item a item.
//
// Degradação por construção: uma edição que falha não derruba o lote — o
// erro fica isolado no resultado dela. Determinismo: mesmos inputs com o
// mesmo geradoEm produzem o mesmo rascunho, bit a bit (o caller que
// compara hashes entre rodadas passa geradoEm explícito; o default é o
// relógio, como na engine).

import type { RetroCarga } from "./retrospectiva-carga";
import {
  montarEntradaDaCarga,
  montarSequenciaDaEdicao,
  type CenaSpec,
  type CopyDoCapitulo,
} from "./retrospectiva-edicao-cenas";
import type {
  RetroConectorOmitido,
  RetroConectorPronto,
  RetroCenaSuprimida,
} from "./retrospectiva-conectores";
import type { RetroOmissao } from "./retrospectiva-engine-copy";
import type { PapelRetro } from "./retrospectiva-momentos";
import { sha256Canonico } from "./retrospectiva-engine-fatos";
import {
  cargaComRegistrosResumidos,
  type MomentoRegistros,
} from "./retrospectiva-notas-ia";

export type RetroDryRunPar = {
  pessoaId: string;
  papel: PapelRetro;
  /** Carga completa já montada pelo caller (carregarRetro* no batch real,
   *  fixture em teste). Null = sem acesso ou sem encontros — vira erro
   *  isolado auditável, não derruba o lote. */
  carga: RetroCarga | null;
  /** Envelope raw da copy do modelo por capítulo (apelido da dupla),
   *  preenchido só pelo lote com a flag ligada; ausente = só regra. */
  copyRaw?: readonly string[];
  /** Resumos das notas internas do mentor por dupla, já validados, que o
   *  lote preencheu com RETROSPECTIVA_NOTAS_IA=1. As notas em si nunca
   *  chegam ao par: só o que passou no validador. */
  registrosResumidos?: Readonly<Record<string, MomentoRegistros>>;
  /** Resumos "como foi o ano" dos anexos PDF do mentor por dupla, já
   *  validados, que o lote preencheu com RETROSPECTIVA_ANEXOS_IA=1.
   *  Vale só para edição de mentor (guard em montarRascunhoDryRun): a
   *  edição do jovem nunca recebe insumo de anexo. */
  anexosResumidos?: Readonly<Record<string, MomentoRegistros>>;
};

export type RetroDryRunChecklistItem = {
  id:
    | "totais_batem"
    | "tema_resolvido_ou_pergunta"
    | "transicoes_presentes"
    | "privacidade_papel"
    | "sem_primeira_pessoa_da_leitora"
    | "sem_fallback_neutro"
    | "sem_slots_pendentes";
  ok: boolean;
  detalhe?: string;
};

export type RetroDryRunRascunho = {
  pessoaId: string;
  papel: PapelRetro;
  edicao_key: string;
  fontes_hash: string;
  geradoEm: string;
  sequencia: CenaSpec[];
  conectores: RetroConectorPronto[];
  omissoesConectores: RetroConectorOmitido[];
  cenasSuprimidas: RetroCenaSuprimida[];
  omissoesCopy: RetroOmissao[];
  copyPorCapitulo: CopyDoCapitulo[];
  slotsPendentes: string[];
  checklist: RetroDryRunChecklistItem[];
};

export type RetroDryRunResultado =
  | { ok: true; rascunho: RetroDryRunRascunho }
  | { ok: false; pessoaId: string; papel: PapelRetro; erro: string };

/** Primeira pessoa do LEITOR (minha/meu/mim/comigo) é zero mecânico da
 *  biblioteca v7 — a voz de primeira pessoa nos textos é sempre a da Liza
 *  em ato de curadoria, nunca o leitor falando de si. */
const PRIMEIRA_PESSOA_LEITORA = /\b(minha|minhas|meu|meus|mim|comigo)\b/i;

const SLOT_PENDENTE = /\{[a-z0-9_]+\}/gi;
const TEM_SLOT_PENDENTE = /\{[a-z0-9_]+\}/i;

function textosFinais(sequencia: readonly CenaSpec[]) {
  return sequencia.flatMap((cena) => {
    if (cena.tipo === "conector" || cena.tipo === "copy") {
      return [{ chave: cena.chave, texto: cena.texto }];
    }
    return [];
  });
}

export function checklistDaEdicao(input: {
  carga: RetroCarga;
  sequencia: CenaSpec[];
  conectores: RetroConectorPronto[];
}): { checklist: RetroDryRunChecklistItem[]; slotsPendentes: string[] } {
  const { carga, sequencia, conectores } = input;
  const checklist: RetroDryRunChecklistItem[] = [];
  const papel = carga.papel === "mentor" ? "mentor" : "jovem";

  // 1. totais da edição batem com a soma das fontes dos capítulos
  const somaRealizados = carga.jornadas.reduce(
    (soma, jornada) => soma + jornada.dados.resumo.realizados,
    0,
  );
  const somaDpp = carga.jornadas
    .filter((jornada) => jornada.trilha === "dpp")
    .reduce((soma, jornada) => soma + jornada.dados.resumo.realizados, 0);
  const somaEsp = somaRealizados - somaDpp;
  const totais = carga.edicao.totais;
  const cartaz = sequencia.find(c => c.tipo === "card")?.payload;
  const capitulosConferidos = carga.edicao.jornadas.every((bloco, indice) => {
    const fonte = carga.jornadas.find(j => j.duplaId === bloco.duplaId);
    const cena = sequencia.find(c => c.indiceCapitulo === indice && c.tipo === "momento" && c.tipoMomento === "numeros");
    return fonte && cena?.tipo === "momento" && cena.momento.tipo === "numeros" &&
      cena.momento.realizados === fonte.dados.encontros.length &&
      cena.momento.realizados === fonte.dados.resumo.realizados;
  });
  const totaisBatem =
    capitulosConferidos &&
    cartaz?.realizados === somaRealizados &&
    cartaz.encontrosDpp === somaDpp && cartaz.sessoesEspecialista === somaEsp &&
    totais.realizados === somaRealizados &&
    totais.encontrosDpp === somaDpp &&
    totais.sessoesEspecialista === somaEsp;
  checklist.push({
    id: "totais_batem",
    ok: totaisBatem,
    detalhe: totaisBatem
      ? `${somaRealizados} realizados em ${carga.jornadas.length} capítulo(s)`
      : `cartaz ${cartaz?.realizados ?? "ausente"} × edição ${totais.realizados}/${totais.encontrosDpp}/${totais.sessoesEspecialista} × fontes ${somaRealizados}/${somaDpp}/${somaEsp}`,
  });

  // Uma virada de capítulo precisa de abertura. Um assunto sem evidência não ganha chamada.
  const indicesCapitulos = carga.edicao.jornadas.map((_, indice) => indice);
  const semTransicao: number[] = [];
  const leituras: string[] = [];
  let temaCoerente = true;
  for (const indice of indicesCapitulos) {
    const transicao = conectores.find(
      (conector) =>
        conector.indiceCapitulo === indice &&
        conector.juncao === "transicao_blocos",
    );
    const grupo = sequencia.filter(c => c.indiceCapitulo === indice);
    const capa = grupo.findIndex(c => c.tipo === "momento" && c.tipoMomento === "capa");
    const abertura = grupo[capa + 1];
    if (capa < 0 || abertura?.tipo !== "conector" || abertura.juncao !== "abertura" ||
        !abertura.texto.trim() || !conectores.some(c => c.indiceCapitulo === indice &&
          c.juncao === "abertura" && c.texto === abertura.texto && !c.fallback)) {
      semTransicao.push(indice + 1);
    }
    if (!transicao) {
      leituras.push(`cap${indice}: sem chamada de tema`);
      continue;
    }
    if (transicao.variante === 1) {
      leituras.push(`cap${indice}: tema resolvido`);
      if (TEM_SLOT_PENDENTE.test(transicao.texto)) {
        temaCoerente = false;
        leituras.push(`cap${indice}: variante de tema sem tema interpolado`);
      }
    } else {
      leituras.push(`cap${indice}: variante-pergunta`);
    }
  }
  checklist.push({
    id: "transicoes_presentes",
    ok: semTransicao.length === 0,
    detalhe:
      semTransicao.length === 0
        ? `${indicesCapitulos.length} capítulo(s) com transição`
        : `sem transição nos capítulos ${semTransicao.join(",")}`,
  });
  checklist.push({
    id: "tema_resolvido_ou_pergunta",
    ok: temaCoerente,
    detalhe: leituras.join(" · ") || "sem capítulos",
  });

  // 4. privacidade por papel — cartão S1 + FE-1. No recorte mentor o
  // payload não carrega contagem de jornadas nem nome de jovem, por
  // tipagem. FE-1: a varredura de nomes cobre TAMBÉM os textos finais de
  // conector/copy — não só o cartão. Na pipeline saudável a poda zera os
  // nomes antes da composição e a lista vem vazia; este scan é a defesa
  // em profundidade para o dia em que uma regressão deixar nome passar
  // (um tema de assunto, um trecho de copy) — a auditoria reprova em vez
  // de publicar.
  const finais = textosFinais(sequencia);
  const card = sequencia.find((cena) => cena.tipo === "card");
  let privacidadeOk = true;
  let privacidadeDetalhe = "cartão dentro da guarda S1";
  if (card?.tipo === "card" && papel === "mentor") {
    const serializado = JSON.stringify(card.payload);
    const nomes = [
      ...carga.edicao.jornadas.map(b => b.mentoradoNome),
      ...carga.jornadas.map(j => j.dados.resumo.mentoradoNome),
    ].filter((nome): nome is string => !!nome && nome !== "a jovem");
    if ("jornadas" in card.payload || card.payload.nome != null) {
      privacidadeOk = false;
      privacidadeDetalhe = "cartão do mentor carrega contagem ou nome";
    } else if (nomes.some((nome) => serializado.includes(nome))) {
      privacidadeOk = false;
      privacidadeDetalhe = "nome de jovem serializado no cartão do mentor";
    } else {
      const vazadas = finais.filter((cena) =>
        nomes.some((nome) => cena.texto.includes(nome)),
      );
      if (vazadas.length > 0) {
        privacidadeOk = false;
        privacidadeDetalhe = `nome de jovem em texto final: ${vazadas
          .map((cena) => cena.chave)
          .join(",")}`;
      }
    }
  }
  checklist.push({
    id: "privacidade_papel",
    ok: privacidadeOk,
    detalhe: privacidadeDetalhe,
  });

  // 5. zero primeira pessoa da leitora nos textos finais interpolados
  const emPrimeiraPessoa = finais.filter((cena) =>
    PRIMEIRA_PESSOA_LEITORA.test(cena.texto),
  );
  checklist.push({
    id: "sem_primeira_pessoa_da_leitora",
    ok: emPrimeiraPessoa.length === 0,
    detalhe:
      emPrimeiraPessoa.length === 0
        ? `${finais.length} textos limpos`
        : `minha/meu/mim/comigo em ${emPrimeiraPessoa.map((cena) => cena.chave).join(",")}`,
  });

  // 6. fallback neutro em uso — sinal de auditoria (a junção não achou
  // variante específica), listado por junção e capítulo
  const fallbacks = conectores.filter((conector) => conector.fallback);
  checklist.push({
    id: "sem_fallback_neutro",
    ok: fallbacks.length === 0,
    detalhe:
      fallbacks.length === 0
        ? "nenhum fallback neutro"
        : fallbacks
            .map((conector) => `cap${conector.indiceCapitulo}:${conector.juncao}`)
            .join(","),
  });

  // 7. slots pendentes — resto de interpolação visível em texto final
  const slotsPendentes = [
    ...new Set(
      finais.flatMap((cena) => [
        ...(cena.texto.match(SLOT_PENDENTE) ?? []),
      ]),
    ),
  ].sort();
  checklist.push({
    id: "sem_slots_pendentes",
    ok: slotsPendentes.length === 0,
    detalhe:
      slotsPendentes.length === 0
        ? "interpolação completa"
        : slotsPendentes.join(","),
  });

  return { checklist, slotsPendentes };
}

/** Com resumo das notas, o hash ganha as duplas resumidas: ligar a flag
 *  depois de um rascunho só de regra abre versão nova na fila, e rodar de
 *  novo com o mesmo conjunto continua sendo no-op (o texto do modelo varia,
 *  o que a coordenação já revisou não). */
function hashComResumos(
  base: string,
  resumos: RetroDryRunPar["registrosResumidos"],
  anexos?: RetroDryRunPar["anexosResumidos"],
): string {
  const duplas = [...new Set([...Object.keys(resumos ?? {}), ...Object.keys(anexos ?? {})])].sort();
  if (!duplas.length) return base;
  // Forma antiga (só notas) fica bit a bit a mesma; o marcador de anexos
  // só entra quando há resumo de anexo aplicado.
  return sha256Canonico({
    base,
    ...(Object.keys(resumos ?? {}).length ? { notas_ia: 1 } : {}),
    ...(Object.keys(anexos ?? {}).length ? { anexos_ia: 1 } : {}),
    duplas,
  }).slice(0, 24);
}

/** Monta o rascunho de UMA edição — lança em falha inesperada; quem isola
 *  o erro por edição é o executarDryRunRetro. */
export function montarRascunhoDryRun(
  par: RetroDryRunPar,
  opcoes: { geradoEm?: string } = {},
): RetroDryRunRascunho {
  if (!par.carga) {
    throw new Error("carga_ausente");
  }
  const geradoEm = opcoes.geradoEm ?? new Date().toISOString();
  const entrada = montarEntradaDaCarga(par.carga, geradoEm);
  // Os resumos trocam só a tela de registros; fatos e hash saem da carga.
  // Anexo é insumo da edição do mentor apenas: numa carga de jovem o
  // campo é ignorado mesmo se o lote o tiver preenchido por engano. Com
  // as duas flags, o resumo de anexo vence a tela da dupla (é a fonte
  // mais rica do "como foi o ano" e chegou depois no lote).
  const anexosAplicados =
    par.carga.papel === "mentor" ? par.anexosResumidos : undefined;
  const cargaDaSequencia = cargaComRegistrosResumidos(par.carga, {
    ...par.registrosResumidos,
    ...anexosAplicados,
  });
  // O raw do lote é só o apelido: as outras cenas não viram omissões.
  const sequenciaCompleta = montarSequenciaDaEdicao(cargaDaSequencia, {
    rawPorCapitulo: par.copyRaw,
    cenaIds: par.copyRaw ? ["perfil"] : undefined,
  });
  const { checklist, slotsPendentes } = checklistDaEdicao({
    carga: par.carga,
    sequencia: sequenciaCompleta.cenas,
    conectores: sequenciaCompleta.conectores,
  });
  return {
    pessoaId: par.pessoaId,
    papel: par.papel,
    edicao_key: entrada.edicao_key,
    fontes_hash: hashComResumos(entrada.fontes_hash, par.registrosResumidos, anexosAplicados),
    geradoEm,
    sequencia: sequenciaCompleta.cenas,
    conectores: sequenciaCompleta.conectores,
    omissoesConectores: sequenciaCompleta.omissoesConectores,
    cenasSuprimidas: sequenciaCompleta.cenasSuprimidas,
    omissoesCopy: sequenciaCompleta.copyPorCapitulo.flatMap(
      (capitulo) => capitulo.omissoes,
    ),
    copyPorCapitulo: sequenciaCompleta.copyPorCapitulo,
    slotsPendentes,
    checklist,
  };
}

/** Batch read-only sobre a lista de pares: cada edição vira um rascunho
 *  em memória ou um erro isolado — nunca um throw no lote. */
export function executarDryRunRetro(
  pares: readonly RetroDryRunPar[],
  opcoes: { geradoEm?: string } = {},
): RetroDryRunResultado[] {
  return pares.map((par) => {
    try {
      return { ok: true as const, rascunho: montarRascunhoDryRun(par, opcoes) };
    } catch (erro) {
      return {
        ok: false as const,
        pessoaId: par.pessoaId,
        papel: par.papel,
        erro: erro instanceof Error ? erro.message : String(erro),
      };
    }
  });
}
