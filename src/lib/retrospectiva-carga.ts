import { eventosDoCronograma, passosDaTrilha } from "./ciclo";
import { resumoAvaliacaoJovem } from "./avaliacao-agregado";
import type { FormularioCampo } from "./forms/schema";
import { getInstrumentosDaDupla } from "./forms/queries";
import {
  getCicloEventos,
  getDupla,
  getEspecialistaEventos,
  getMe,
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
};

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
  dupla: JovemDuplaValida;
  jornada: JovemJornadaDados | null;
  eventos: CicloEvento[];
  encontros: JovemEncontro[];
  avaliacoes: JovemAvaliacao[];
  encaminhamentos: JovemEncaminhamento[];
  mentoradoNome: string;
}): Promise<RetroJornadaCarga | null> {
  const {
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
    getPdmDaDupla(dupla.id).catch(() => null),
    getPdmResumo(dupla.id).catch(() => null),
    ehDuplaDaRpc
      ? Promise.resolve(null)
      : getInstrumentosDaDupla(dupla.id).catch(() => []),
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
  };
}

/** O recorte da jovem — compõe TODAS as duplas DPP visíveis em
 *  `jovem_duplas` (rematch anterior + corrente) e as trilhas especialista.
 *  A RPC `jovem_jornada` continua sendo fonte rica só da DPP corrente; as
 *  demais usam calendário oficial + as próprias views/RPCs já escopadas. */
export async function carregarRetroJovem(): Promise<RetroCarga | null> {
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
    getMe(),
    getJovemJornada().catch(() => null),
    getJovemEncontros(),
    getJovemAvaliacoes(),
    getJovemDuplas(),
    getJovemEncaminhamentos(),
    getJovemTrilhaEsp(),
    getCicloEventos().catch(() => []),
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
  return cargaDaEdicao(edicao, "jovem");
}

async function capituloMentor(input: {
  dupla: Dupla;
  eventos: CicloEvento[];
  especialistaEventos: Awaited<ReturnType<typeof getEspecialistaEventos>>;
}): Promise<RetroJornadaCarga | null> {
  const { dupla, eventos, especialistaEventos } = input;
  const ehEsp = dupla.trilha === "especialista";
  const [encerramento, instrumentos, mediaJovem, pdmResumo] = await Promise.all(
    [
      getEncerramentoDaDupla(dupla.id),
      getInstrumentosDaDupla(dupla.id),
      !ehEsp ? getAvaliacaoMediaDpp(dupla.id) : Promise.resolve(null),
      !ehEsp ? getPdmResumo(dupla.id).catch(() => null) : Promise.resolve(null),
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
  };
}

/** O recorte agregado do mentor — todas as duplas em que ele é o mentor,
 *  cada uma como capítulo estável. Duplas que ele só supervisiona não entram:
 *  a retrospectiva é da prática dele como mentor, não do escopo de staff. */
export async function carregarRetroMentor(): Promise<RetroCarga | null> {
  const [me, duplas, eventos, especialistaEventos] = await Promise.all([
    getMe(),
    getMinhasDuplas(),
    getCicloEventos().catch(() => []),
    getEspecialistaEventos().catch(() => []),
  ]);
  if (!me) return null;

  const proprias = duplas
    .filter((dupla) => dupla.mentor?.id === me.id)
    .sort(porInicio);
  const capitulos = await Promise.all(
    proprias.map((dupla) =>
      capituloMentor({ dupla, eventos, especialistaEventos }),
    ),
  );
  const candidatas = capitulos.filter(
    (capitulo): capitulo is RetroJornadaCarga => capitulo != null,
  );
  const edicao = comporEdicaoRetrospectiva(candidatas, {
    leitorId: me.id,
    papel: "mentor",
  });
  return cargaDaEdicao(edicao, "mentor");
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
