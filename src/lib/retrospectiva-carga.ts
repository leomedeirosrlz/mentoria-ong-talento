import type { SupabaseClient } from "@supabase/supabase-js";
import { eventosDoCronograma, passosDaTrilha } from "./ciclo";
import { resumoAvaliacaoJovem } from "./avaliacao-agregado";
import type { FormularioCampo } from "./forms/schema";
import { getInstrumentosDaDupla } from "./forms/queries";
import {
  getCicloEventos,
  getDupla,
  getEspecialistaEventos,
  getMe,
  getMeComCliente,
  getMinhasDuplas,
} from "./queries";
import { getAvaliacaoMediaDpp, getJovemAvaliacoes } from "./queries-avaliacao";
import { getEncerramentoDaDupla } from "./queries-encerramento";
import {
  getJovemDuplas,
  getJovemEncaminhamentos,
  getJovemEncontros,
  getJovemJornada,
  getJovemTrilhaEsp,
  type JovemEncontro,
} from "./queries-jovem";
import type { JovemAvaliacao } from "./queries-avaliacao";
import { getPdmDaDupla, getPdmResumo } from "./queries-pdm";
import type { JovemJornadaDados } from "./jornada";
import {
  dadosRetrospectiva,
  dadosRetrospectivaJovem,
  retrospectivaDesbloqueada,
  type DadosRetrospectiva,
  type FaseRetrospectiva,
} from "./retrospectiva";
import {
  comporEdicaoRetrospectiva,
  podarDadosDoRecorteMentor,
  type EdicaoRetrospectiva,
  type OrigemJornadaEdicao,
} from "./retrospectiva-edicao";
import {
  momentosRetrospectiva,
  type PapelRetro,
  type RetroMomento,
} from "./retrospectiva-momentos";
import {
  getDuplaEventosStatus,
  type DuplaEventoStatusRow,
} from "./queries-dupla-eventos";
import { carregarContagemAtividadeRetro } from "./retrospectiva-atividade-carga";
import type {
  RetroAtividadeFonte,
  RetroAvaliacaoFonte,
} from "./retrospectiva-engine-fatos";
import { conversasRegistradas, tempoRegistrado } from "./retrospectiva-stories";
import { turmaLonga } from "./turma";
import type {
  CicloEvento,
  Dupla,
  DuplaStatus,
  JovemDupla,
  JovemEncaminhamento,
  Trilha,
} from "./types";

// REALIZA-379 / F5 — as cargas da experiência leem daqui para que página e
// arte nunca divirjam. Na fatia pessoa-agregada a chave é `leitorId`
// (`profiles.id` de quem lê): a dupla vira capítulo com `origem` estável.
// A jovem usa só projeções já liberadas pra ela; o mentor agrega as próprias
// duplas com nome da jovem podado e sem notas internas. Null = sem acesso ou
// sem encontros realizados (fase "zerada").

export type RetroJornadaCarga = {
  origem: OrigemJornadaEdicao;
  duplaId: string;
  trilha: Trilha;
  fase: FaseRetrospectiva;
  dados: DadosRetrospectiva;
  momentos: RetroMomento[];
  /** Transições de status da dupla no ledger 0140, já filtradas para ESTA
   *  jornada — a fonte do fato de retorno (pausa→retomada) na engine.
   *  Sob a RLS atual a jovem não lê dupla_eventos: na carga dela a lista
   *  vem vazia e o fato simplesmente não existe (degradação correta). */
  eventosDupla?: readonly DuplaEventoStatusRow[];
  /** FD-3 — fonte completa da engine atravessando a carga. Todos opcionais
   *  e degradáveis: ausência/falha da fonte significa fato não emitido,
   *  nunca quebra da carga. São metadados da jornada (como o ledger): a
   *  composição recria os blocos, então quem monta anexa depois pelo
   *  duplaId — ver comFontesDeCapitulo. */
  /** Minutos somados das sessões realizadas da dupla (duracao_min, mesmo
   *  tempoRegistrado do stories legado — sessão combinada conta uma vez;
   *  null se alguma sessão ficou sem duração). Alimenta tempo:total e o
   *  slot horas_de_encontro. */
  minutosEmDupla?: number | null;
  /** Conversas realizadas com a sessão combinada contada uma vez: a soma de
   *  minutos é delas, não dos encontros do cronograma. */
  conversasEmDupla?: number | null;
  /** Contagem crua de atividade da jovem na janela do capítulo (mesmas
   *  leituras da edição legada). Sem caminho legado pro mentor — ausente
   *  na carga dele por construção, não por falha. */
  atividade?: RetroAtividadeFonte | null;
  /** Detalhe das avaliações da dupla (sentimento/avancei/temas) no recorte
   *  que o papel já lê — a engine reforça o gate por papel nos fatos. */
  avaliacoes?: readonly RetroAvaliacaoFonte[];
  /** Declaração de Visão do PDM — só povoa o recorte da jovem. */
  visao?: string | null;
  /** Label da turma da dupla, no formato longo do stories legado. */
  turma?: string | null;
};

/** Client injetado pelo caller (lote batch): quando presente, toda leitura
 *  da carga roda sob a RLS desse client — nunca na sessão do request. Sem
 *  ele, o comportamento das páginas fica intacto (sessão via cookie). */
export type RetroCargaOpcoes = { cliente?: SupabaseClient };

export type RetroCarga = {
  leitorId: string;
  papel: PapelRetro;
  fase: FaseRetrospectiva;
  multiJornada: boolean;
  momentos: RetroMomento[];
  jornadas: RetroJornadaCarga[];
  edicao: EdicaoRetrospectiva;
};

type JovemDuplaValida = JovemDupla & {
  id: string;
  status: DuplaStatus;
};

function trilhaDaDuplaJovem(dupla: JovemDupla): Trilha {
  return dupla.trilha === "especialista" ? "especialista" : "dpp";
}

function origemDaDuplaJovem(dupla: JovemDuplaValida): OrigemJornadaEdicao {
  return {
    duplaId: dupla.id,
    trilha: trilhaDaDuplaJovem(dupla),
    status: dupla.status,
    iniciadaEm: dupla.iniciada_em ?? null,
    encerradaEm: dupla.encerrada_em ?? null,
  };
}

function origemDaDupla(dupla: Dupla): OrigemJornadaEdicao {
  return {
    duplaId: dupla.id,
    trilha: dupla.trilha,
    status: dupla.status,
    iniciadaEm: dupla.iniciada_em ?? null,
    encerradaEm: dupla.encerrada_em ?? null,
  };
}

function porInicio<T extends { iniciada_em?: string | null }>(a: T, b: T) {
  const ai = a.iniciada_em ?? "9999-12-31";
  const bi = b.iniciada_em ?? "9999-12-31";
  return ai.localeCompare(bi);
}

function jornadasDaEdicao(edicao: EdicaoRetrospectiva): RetroJornadaCarga[] {
  return edicao.jornadas.map((jornada) => ({
    origem: jornada.origem,
    duplaId: jornada.duplaId,
    trilha: jornada.trilha,
    fase: jornada.fase,
    dados: jornada.dados,
    momentos: jornada.momentos,
  }));
}

/** Anexa o ledger de eventos às jornadas da carga pronta: uma leitura em
 *  lote por carga, cada jornada recebe SÓ os eventos da própria dupla —
 *  o fato de retorno de um capítulo nunca lê a transição de outro. Fica
 *  depois da composição de propósito: comporEdicaoRetrospectiva recria os
 *  blocos e só os campos da edição atravessam, então o ledger é metadado
 *  da carga, não da edição. */
async function comEventosDaDupla(
  carga: RetroCarga | null,
  cliente?: SupabaseClient,
): Promise<RetroCarga | null> {
  if (!carga) return carga;
  const eventos = await getDuplaEventosStatus(
    carga.jornadas.map((jornada) => jornada.duplaId),
    cliente,
  );
  return {
    ...carga,
    jornadas: carga.jornadas.map((jornada) => ({
      ...jornada,
      eventosDupla: eventos.filter((evento) => evento.dupla_id === jornada.duplaId),
    })),
  };
}

/** Janela de atividade de um capítulo — mesma leitura da superfície
 *  legada: começa na turma/início da dupla/primeiro encontro e fecha no
 *  encerramento (ou no último encontro de uma dupla fechada). Dupla em
 *  andamento tem fim aberto (= agora, dentro de janelaDaAtividade). Dupla
 *  fechada sem data nenhuma não sustenta janela — início null, fonte
 *  ausente, nenhum fato inventado. */
function janelaAtividadeCapitulo(
  dupla: {
    status: DuplaStatus;
    iniciada_em?: string | null;
    encerrada_em?: string | null;
  },
  dados: DadosRetrospectiva,
): { inicio: string | null; fim: string | null } {
  const datas = dados.encontros
    .flatMap((encontro) => (encontro.data ? [encontro.data] : []))
    .sort();
  const fechada =
    dupla.status === "concluida" ||
    dupla.status === "encerrada" ||
    !!dupla.encerrada_em;
  const fim = dupla.encerrada_em ?? (fechada ? (datas.at(-1) ?? null) : null);
  const inicio =
    dados.inicioTurma ?? dupla.iniciada_em ?? datas[0] ?? null;
  return { inicio: fechada && !fim ? null : inicio, fim };
}

/** Anexa a fonte completa (FD-3) às jornadas da carga pronta, casando por
 *  duplaId com os capítulos de origem — mesmo motivo do ledger: a
 *  composição recria os blocos e só os campos da edição atravessam, então
 *  minutos/atividade/avaliações/visão/turma são metadado da carga. */
function comFontesDeCapitulo(
  carga: RetroCarga | null,
  capitulos: readonly RetroJornadaCarga[],
): RetroCarga | null {
  if (!carga) return carga;
  const porDupla = new Map(capitulos.map((capitulo) => [capitulo.duplaId, capitulo]));
  return {
    ...carga,
    jornadas: carga.jornadas.map((jornada) => {
      const fonte = porDupla.get(jornada.duplaId);
      if (!fonte) return jornada;
      return {
        ...jornada,
        minutosEmDupla: fonte.minutosEmDupla ?? null,
        conversasEmDupla: fonte.conversasEmDupla ?? null,
        atividade: fonte.atividade ?? null,
        avaliacoes: fonte.avaliacoes ?? [],
        visao: fonte.visao ?? null,
        turma: fonte.turma ?? null,
      };
    }),
  };
}

function cargaDaEdicao(
  edicao: EdicaoRetrospectiva,
  papel: PapelRetro,
): RetroCarga | null {
  if (edicao.fase === "zerada" || edicao.jornadas.length === 0) return null;
  const jornadas = jornadasDaEdicao(edicao);
  return {
    leitorId: edicao.leitorId,
    papel,
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: edicao.stories.map((story) => story.momento),
    jornadas,
    edicao,
  };
}

async function capituloDppJovem(input: {
  cliente?: SupabaseClient;
  dupla: JovemDuplaValida;
  jornada: JovemJornadaDados | null;
  eventos: CicloEvento[];
  encontros: JovemEncontro[];
  avaliacoes: JovemAvaliacao[];
  encaminhamentos: JovemEncaminhamento[];
  mentoradoNome: string;
}): Promise<RetroJornadaCarga | null> {
  const {
    cliente,
    dupla,
    jornada,
    eventos,
    encontros,
    avaliacoes,
    encaminhamentos,
    mentoradoNome,
  } = input;
  const ehDuplaDaRpc = jornada?.dupla_id === dupla.id;
  const cronogramaOficial = eventosDoCronograma(
    eventos,
    dupla.cronograma_id ?? null,
  ).map((evento) => ({
    titulo: evento.titulo,
    numero: evento.numero,
    data: evento.data,
    tipo: evento.tipo,
    fase: evento.fase,
    instrumentos: evento.instrumentos ?? [],
  }));
  const cronograma =
    ehDuplaDaRpc && jornada?.cronograma?.length
      ? jornada.cronograma
      : cronogramaOficial;

  const [pdm, pdmResumo, instrumentosDiretos] = await Promise.all([
    getPdmDaDupla(dupla.id, cliente).catch(() => null),
    getPdmResumo(dupla.id, cliente).catch(() => null),
    ehDuplaDaRpc
      ? Promise.resolve(null)
      : getInstrumentosDaDupla(dupla.id, cliente).catch(() => []),
  ]);
  const instrumentos = ehDuplaDaRpc
    ? (jornada?.instrumentos ?? []).map((instrumento) => ({
        sistema: instrumento.sistema,
        campos: (instrumento.campos as FormularioCampo[] | null) ?? [],
        entregas: instrumento.entregas,
      }))
    : (instrumentosDiretos ?? []);

  const encontrosDaDupla = encontros.filter((e) => e.dupla_id === dupla.id);
  const avaliacoesDaDupla = avaliacoes.filter((a) => a.dupla_id === dupla.id);
  const desbloqueada = ehDuplaDaRpc
    ? Boolean(jornada?.retrospectiva?.desbloqueada)
    : retrospectivaDesbloqueada({
        trilha: "dpp",
        status: dupla.status,
        iniciada_em: dupla.iniciada_em ?? null,
        encerrada_em: dupla.encerrada_em ?? null,
        encontros: encontrosDaDupla,
      });

  const dados = dadosRetrospectivaJovem({
    inicioTurma: ehDuplaDaRpc
      ? jornada?.retrospectiva?.inicio_turma
      : undefined,
    dupla: {
      trilha: "dpp",
      status: dupla.status,
      iniciada_em: dupla.iniciada_em ?? null,
      encerrada_em: dupla.encerrada_em ?? null,
      mentorNome: dupla.mentor_nome_social ?? dupla.mentor_nome ?? "Seu mentor",
    },
    mentoradoNome,
    cronograma,
    encontros: encontrosDaDupla,
    // A RPC `jovem_jornada` projeta os temas só da dupla escolhida. Nas DPP
    // anteriores o tema fica null nesta fatia: `registros` não é legível pela
    // jovem e a regra do repo reserva qualquer SQL novo ao lead/orquestrador.
    temas: ehDuplaDaRpc ? (jornada?.retrospectiva?.encontros ?? []) : [],
    avaliacoes: avaliacoesDaDupla.flatMap((a) =>
      a.encontro?.numero != null
        ? [{ numero: a.encontro.numero, estrelas: a.estrelas, temas: a.temas }]
        : [],
    ),
    combinados: encaminhamentos.filter((c) => c.dupla_id === dupla.id),
    instrumentos,
    pdm: pdmResumo,
    desbloqueada,
  });

  if (dados.fase === "zerada") return null;
  const janelaAtividade = janelaAtividadeCapitulo(dupla, dados);
  const atividade = await carregarContagemAtividadeRetro(
    janelaAtividade.inicio,
    janelaAtividade.fim,
    cliente,
  ).catch(() => null);
  const origem = origemDaDuplaJovem(dupla);
  return {
    origem,
    duplaId: dupla.id,
    trilha: "dpp",
    fase: dados.fase,
    dados,
    momentos: momentosRetrospectiva(dados, {
      papel: "jovem",
      avaliacoes: avaliacoesDaDupla,
      visao: pdm?.visao ?? null,
    }),
    minutosEmDupla: tempoRegistrado(encontrosDaDupla),
    conversasEmDupla: conversasRegistradas(encontrosDaDupla),
    atividade,
    avaliacoes: avaliacoesDaDupla.flatMap((avaliacao) =>
      avaliacao.encontro?.numero != null
        ? [
            {
              numero: avaliacao.encontro.numero,
              estrelas: avaliacao.estrelas,
              temas: avaliacao.temas,
              sentimento: avaliacao.sentimento,
              avancei: avaliacao.avancei,
            },
          ]
        : [],
    ),
    visao: pdm?.visao ?? null,
    turma: dupla.turma ? turmaLonga(dupla.turma) : null,
  };
}

/** O recorte da jovem — compõe TODAS as duplas DPP visíveis em
 *  `jovem_duplas` (rematch anterior + corrente) e as trilhas especialista.
 *  A RPC `jovem_jornada` continua sendo fonte rica só da DPP corrente; as
 *  demais usam calendário oficial + as próprias views/RPCs já escopadas. */
export async function carregarRetroJovem(
  opcoes: RetroCargaOpcoes = {},
): Promise<RetroCarga | null> {
  const cliente = opcoes.cliente;
  const [
    me,
    jornada,
    encontros,
    avaliacoes,
    duplas,
    encaminhamentos,
    trilhaEsp,
    eventos,
  ] = await Promise.all([
    cliente ? getMeComCliente(cliente) : getMe(),
    getJovemJornada(cliente).catch(() => null),
    getJovemEncontros(cliente),
    getJovemAvaliacoes(cliente),
    getJovemDuplas(cliente),
    getJovemEncaminhamentos(cliente),
    getJovemTrilhaEsp(cliente),
    getCicloEventos(cliente).catch(() => []),
  ]);
  if (!me) return null;

  const mentoradoNome = me.nome_social || me.nome;
  const duplasValidas = duplas.filter(
    (d): d is JovemDuplaValida => d.id != null && d.status != null,
  );
  const duplasDpp = duplasValidas
    .filter((d) => trilhaDaDuplaJovem(d) === "dpp")
    .sort(porInicio);
  const duplasEsp = duplasValidas
    .filter((d) => trilhaDaDuplaJovem(d) === "especialista")
    .sort(porInicio);

  const capitulosDpp = await Promise.all(
    duplasDpp.map((dupla) =>
      capituloDppJovem({
        cliente,
        dupla,
        jornada,
        eventos,
        encontros,
        avaliacoes,
        encaminhamentos,
        mentoradoNome,
      }),
    ),
  );

  const cronogramaEsp = trilhaEsp.map((p) => ({
    numero: p.numero,
    data: null,
    tipo: "encontro",
    fase: null,
    instrumentos: [] as string[],
  }));
  const temasEsp = trilhaEsp.map((p) => ({
    numero: p.numero,
    tema: p.titulo,
  }));

  const capitulosEsp = await Promise.all(
    duplasEsp.map(async (duplaEsp) => {
      const encontrosEsp = encontros.filter((e) => e.dupla_id === duplaEsp.id);
      const avaliacoesEsp = avaliacoes.filter(
        (a) => a.dupla_id === duplaEsp.id,
      );
      const combinadosEsp = encaminhamentos.filter(
        (c) => c.dupla_id === duplaEsp.id,
      );
      const desbloqueadaEsp = retrospectivaDesbloqueada({
        trilha: "especialista",
        status: duplaEsp.status,
        iniciada_em: duplaEsp.iniciada_em ?? null,
        encerrada_em: duplaEsp.encerrada_em ?? null,
        encontros: encontrosEsp,
      });

      const dadosEsp = dadosRetrospectivaJovem({
        dupla: {
          trilha: "especialista",
          status: duplaEsp.status,
          iniciada_em: duplaEsp.iniciada_em ?? null,
          encerrada_em: duplaEsp.encerrada_em ?? null,
          mentorNome:
            duplaEsp.mentor_nome_social ??
            duplaEsp.mentor_nome ??
            "Seu especialista",
        },
        mentoradoNome,
        cronograma: cronogramaEsp,
        encontros: encontrosEsp,
        temas: temasEsp,
        avaliacoes: avaliacoesEsp.flatMap((a) =>
          a.encontro?.numero != null
            ? [
                {
                  numero: a.encontro.numero,
                  estrelas: a.estrelas,
                  temas: a.temas,
                },
              ]
            : [],
        ),
        combinados: combinadosEsp,
        // trilha especialista omite PDM e Roda da Vida
        instrumentos: [],
        pdm: null,
        desbloqueada: desbloqueadaEsp,
      });

      if (dadosEsp.fase === "zerada") return null;
      const janelaEsp = janelaAtividadeCapitulo(duplaEsp, dadosEsp);
      const atividadeEsp = await carregarContagemAtividadeRetro(
        janelaEsp.inicio,
        janelaEsp.fim,
        cliente,
      ).catch(() => null);
      const origem = origemDaDuplaJovem(duplaEsp);
      return {
        origem,
        duplaId: duplaEsp.id,
        trilha: "especialista" as const,
        fase: dadosEsp.fase,
        dados: dadosEsp,
        momentos: momentosRetrospectiva(dadosEsp, {
          papel: "jovem",
          avaliacoes: avaliacoesEsp,
          visao: null,
        }),
        minutosEmDupla: tempoRegistrado(encontrosEsp),
        conversasEmDupla: conversasRegistradas(encontrosEsp),
        atividade: atividadeEsp,
        avaliacoes: avaliacoesEsp.flatMap((avaliacao) =>
          avaliacao.encontro?.numero != null
            ? [
                {
                  numero: avaliacao.encontro.numero,
                  estrelas: avaliacao.estrelas,
                  temas: avaliacao.temas,
                  sentimento: avaliacao.sentimento,
                  avancei: avaliacao.avancei,
                },
              ]
            : [],
        ),
        visao: null,
        turma: duplaEsp.turma ? turmaLonga(duplaEsp.turma) : null,
      };
    }),
  );

  const candidatas = [...capitulosDpp, ...capitulosEsp].filter(
    (capitulo): capitulo is RetroJornadaCarga => capitulo != null,
  );
  const edicao = comporEdicaoRetrospectiva(candidatas, {
    leitorId: me.id,
    papel: "jovem",
  });
  return comEventosDaDupla(
    comFontesDeCapitulo(cargaDaEdicao(edicao, "jovem"), candidatas),
    cliente,
  );
}

async function capituloMentor(input: {
  cliente?: SupabaseClient;
  dupla: Dupla;
  eventos: CicloEvento[];
  especialistaEventos: Awaited<ReturnType<typeof getEspecialistaEventos>>;
}): Promise<RetroJornadaCarga | null> {
  const { cliente, dupla, eventos, especialistaEventos } = input;
  const ehEsp = dupla.trilha === "especialista";
  const [encerramento, instrumentos, mediaJovem, pdmResumo] = await Promise.all(
    [
      getEncerramentoDaDupla(dupla.id, cliente),
      getInstrumentosDaDupla(dupla.id, cliente),
      !ehEsp ? getAvaliacaoMediaDpp(dupla.id, cliente) : Promise.resolve(null),
      !ehEsp ? getPdmResumo(dupla.id, cliente).catch(() => null) : Promise.resolve(null),
    ],
  );

  const eventosDaDupla = eventosDoCronograma(eventos, dupla.cronograma_id);
  const passos = passosDaTrilha(
    dupla.trilha,
    eventosDaDupla,
    especialistaEventos,
  );
  const avaliacaoJovem =
    mediaJovem && mediaJovem.n > 0
      ? {
          n: mediaJovem.liberado
            ? (mediaJovem.base ?? mediaJovem.n)
            : mediaJovem.n,
          media: mediaJovem.liberado ? (mediaJovem.media ?? null) : null,
          trajetoria: null,
          temasTop: [],
        }
      : null;

  const dadosBrutos = dadosRetrospectiva({
    dupla,
    passos,
    eventos: eventosDaDupla,
    fim: encerramento?.created_at ?? dupla.encerrada_em ?? null,
    pdm: pdmResumo,
    instrumentos: ehEsp
      ? instrumentos.filter((i) => i.sistema !== "roda_vida")
      : instrumentos,
    avaliacaoJovem,
    // a edição agregada do mentor é sobre a prática dele: reflexões,
    // observações, dificuldades e pedidos de apoio do registro ficam fora
    comNotasInternas: false,
    // o título do encontro no cronograma não é assunto da conversa
    semTituloDoCronograma: true,
  });
  if (dadosBrutos.fase === "zerada" || dadosBrutos.resumo.realizados === 0) {
    return null;
  }

  const dados = podarDadosDoRecorteMentor(dadosBrutos);
  const origem = origemDaDupla(dupla);
  return {
    origem,
    duplaId: dupla.id,
    trilha: dupla.trilha,
    fase: dados.fase,
    dados,
    momentos: momentosRetrospectiva(dados, {
      papel: "mentor",
      avaliacoes: [],
    }),
    minutosEmDupla: tempoRegistrado(dupla.encontros),
    conversasEmDupla: conversasRegistradas(dupla.encontros),
    turma: dupla.turma ? turmaLonga(dupla.turma) : null,
  };
}

/** O recorte agregado do mentor — todas as duplas em que ele é o mentor,
 *  cada uma como capítulo estável. Duplas que ele só supervisiona não entram:
 *  a retrospectiva é da prática dele como mentor, não do escopo de staff. */
export async function carregarRetroMentor(
  opcoes: RetroCargaOpcoes = {},
): Promise<RetroCarga | null> {
  const cliente = opcoes.cliente;
  const [me, duplas, eventos, especialistaEventos] = await Promise.all([
    cliente ? getMeComCliente(cliente) : getMe(),
    getMinhasDuplas(cliente),
    getCicloEventos(cliente).catch(() => []),
    getEspecialistaEventos(cliente).catch(() => []),
  ]);
  if (!me) return null;

  const proprias = duplas
    .filter((dupla) => dupla.mentor?.id === me.id)
    .sort(porInicio);
  const capitulos = await Promise.all(
    proprias.map((dupla) =>
      capituloMentor({ cliente, dupla, eventos, especialistaEventos }),
    ),
  );
  const candidatas = capitulos.filter(
    (capitulo): capitulo is RetroJornadaCarga => capitulo != null,
  );
  const edicao = comporEdicaoRetrospectiva(candidatas, {
    leitorId: me.id,
    papel: "mentor",
  });
  return comEventosDaDupla(
    comFontesDeCapitulo(cargaDaEdicao(edicao, "mentor"), candidatas),
    cliente,
  );
}

/** Recorte legado da ficha — mentor da dupla ou staff que o RLS deixa ler
 *  aquela dupla. Permanece por capítulo único para a ficha antiga; a edição
 *  agregada por pessoa usa `carregarRetroJovem` ou `carregarRetroMentor`. */
export async function carregarRetroDupla(
  id: string,
): Promise<RetroCarga | null> {
  const [dupla, eventos, me, encerramento, instrumentos] = await Promise.all([
    getDupla(id),
    getCicloEventos(),
    getMe(),
    getEncerramentoDaDupla(id),
    getInstrumentosDaDupla(id),
  ]);
  if (!dupla || !me) return null;

  const souMentor = dupla.mentor.id === me.id;
  const ehEsp = dupla.trilha === "especialista";
  const [espEventos, mediaJovem, pdmResumo] = await Promise.all([
    ehEsp ? getEspecialistaEventos() : [],
    souMentor && !ehEsp ? getAvaliacaoMediaDpp(id) : null,
    !ehEsp ? getPdmResumo(id).catch(() => null) : null,
  ]);

  const eventosDaDupla = eventosDoCronograma(eventos, dupla.cronograma_id);
  const passos = passosDaTrilha(dupla.trilha, eventosDaDupla, espEventos);
  const avaliacoesVisiveis = souMentor
    ? []
    : dupla.encontros.flatMap((e) =>
        e.avaliacao_jovem ? [{ numero: e.numero, ...e.avaliacao_jovem }] : [],
      );
  // mesmo recorte da ficha (REALIZA-71): o mentor nunca agrega o embed
  const avaliacaoJovem = souMentor
    ? mediaJovem && mediaJovem.n > 0
      ? {
          n: mediaJovem.liberado
            ? (mediaJovem.base ?? mediaJovem.n)
            : mediaJovem.n,
          media: mediaJovem.liberado ? (mediaJovem.media ?? null) : null,
          trajetoria: null,
          temasTop: [],
        }
      : null
    : resumoAvaliacaoJovem(avaliacoesVisiveis);

  const dados = dadosRetrospectiva({
    dupla,
    passos,
    eventos: eventosDaDupla,
    fim: encerramento?.created_at ?? dupla.encerrada_em ?? null,
    pdm: pdmResumo,
    instrumentos: ehEsp
      ? instrumentos.filter((i) => i.sistema !== "roda_vida")
      : instrumentos,
    avaliacaoJovem,
    starSeries: souMentor
      ? undefined
      : avaliacoesVisiveis.map((a) => ({
          numero: a.numero,
          estrelas: a.estrelas,
        })),
    comNotasInternas: true,
  });
  if (dados.fase === "zerada" || dados.resumo.realizados === 0) return null;

  const papel: PapelRetro = souMentor ? "mentor" : "staff";
  const dadosSaida =
    papel === "mentor" ? podarDadosDoRecorteMentor(dados) : dados;
  const momentos = momentosRetrospectiva(dadosSaida, {
    papel,
    avaliacoes: avaliacoesVisiveis,
  });
  const jornadaItem: RetroJornadaCarga = {
    origem: origemDaDupla(dupla),
    duplaId: dupla.id,
    trilha: dupla.trilha,
    fase: dadosSaida.fase,
    dados: dadosSaida,
    momentos,
  };
  const edicao = comporEdicaoRetrospectiva([jornadaItem], {
    leitorId: me.id,
    papel,
  });

  return {
    leitorId: me.id,
    papel,
    fase: edicao.fase,
    multiJornada: false,
    momentos,
    jornadas: [jornadaItem],
    edicao,
  };
}
