import { eventosDoCronograma, passosDaTrilha } from "./ciclo";
import { resumoAvaliacaoJovem } from "./avaliacao-agregado";
import type { FormularioCampo } from "./forms/schema";
import { getInstrumentosDaDupla } from "./forms/queries";
import {
  getCicloEventos,
  getDupla,
  getEspecialistaEventos,
  getMe,
} from "./queries";
import { getAvaliacaoMediaDpp, getJovemAvaliacoes } from "./queries-avaliacao";
import { getEncerramentoDaDupla } from "./queries-encerramento";
import {
  getJovemDuplas,
  getJovemEncaminhamentos,
  getJovemEncontros,
  getJovemJornada,
  getJovemTrilhaEsp,
} from "./queries-jovem";
import { getPdmDaDupla, getPdmResumo } from "./queries-pdm";
import {
  dadosRetrospectiva,
  dadosRetrospectivaJovem,
  retrospectivaDesbloqueada,
  type DadosRetrospectiva,
  type FaseRetrospectiva,
} from "./retrospectiva";
import {
  comporEdicaoRetrospectiva,
  type EdicaoRetrospectiva,
} from "./retrospectiva-edicao";
import {
  momentosRetrospectiva,
  type PapelRetro,
  type RetroMomento,
} from "./retrospectiva-momentos";
import type { Trilha } from "./types";

// REALIZA-379 / F5 — as duas cargas da experiência (página e card exportável
// leem daqui, então a imagem nunca diverge da tela). Mesmas fontes e
// mesmos recortes da 359: a jovem pelo payload da RPC dela e views da
// trilha especialista; a ficha pelo select escopado por RLS. Null = sem
// acesso ou sem encontros realizados (fase "zerada").

export type RetroJornadaCarga = {
  duplaId: string;
  trilha: Trilha;
  fase: FaseRetrospectiva;
  dados: DadosRetrospectiva;
  momentos: RetroMomento[];
};

export type RetroCarga = {
  duplaId: string;
  papel: PapelRetro;
  fase: FaseRetrospectiva;
  multiJornada: boolean;
  momentos: RetroMomento[];
  jornadas: RetroJornadaCarga[];
  edicao: EdicaoRetrospectiva;
};

/** O recorte da jovem — compõe DPP (`jovem_jornada`) e trilhas
 *  especialista (`jovem_duplas` + `encontros` + `jovem_trilha_esp`, sem
 *  PDM nem Roda da Vida), respeitando corte de significância e fase. */
export async function carregarRetroJovem(): Promise<RetroCarga | null> {
  const [
    me,
    jornada,
    encontros,
    avaliacoes,
    duplas,
    encaminhamentos,
    trilhaEsp,
  ] = await Promise.all([
    getMe(),
    getJovemJornada().catch(() => null),
    getJovemEncontros(),
    getJovemAvaliacoes(),
    getJovemDuplas(),
    getJovemEncaminhamentos(),
    getJovemTrilhaEsp(),
  ]);
  if (!me) return null;

  const mentoradoNome = me.nome_social || me.nome;
  const candidatas: RetroJornadaCarga[] = [];

  const duplaDpp = jornada
    ? duplas.find((d) => d.id === jornada.dupla_id)
    : undefined;
  if (jornada && duplaDpp && duplaDpp.status) {
    // o resumo deriva do mesmo doc (cache()); o doc inteiro só pela visão
    const [pdm, pdmResumo] = await Promise.all([
      getPdmDaDupla(jornada.dupla_id).catch(() => null),
      getPdmResumo(jornada.dupla_id).catch(() => null),
    ]);
    const avaliacoesDpp = avaliacoes.filter(
      (a) => a.dupla_id === jornada.dupla_id
    );
    const dadosDpp = dadosRetrospectivaJovem({
      dupla: {
        trilha: (duplaDpp.trilha ?? "dpp") as Trilha,
        status: duplaDpp.status,
        iniciada_em: duplaDpp.iniciada_em,
        encerrada_em: duplaDpp.encerrada_em,
        mentorNome:
          duplaDpp.mentor_nome_social ?? duplaDpp.mentor_nome ?? "Seu mentor",
      },
      mentoradoNome,
      cronograma: jornada.cronograma,
      encontros: encontros.filter((e) => e.dupla_id === jornada.dupla_id),
      temas: jornada.retrospectiva?.encontros ?? [],
      avaliacoes: avaliacoesDpp.flatMap((a) =>
        a.encontro?.numero != null
          ? [{ numero: a.encontro.numero, estrelas: a.estrelas, temas: a.temas }]
          : []
      ),
      combinados: encaminhamentos.filter(
        (c) => c.dupla_id === jornada.dupla_id
      ),
      instrumentos: (jornada.instrumentos ?? []).map((i) => ({
        sistema: i.sistema,
        campos: (i.campos as FormularioCampo[] | null) ?? [],
        entregas: i.entregas,
      })),
      pdm: pdmResumo,
      desbloqueada: Boolean(jornada.retrospectiva?.desbloqueada),
    });

    if (dadosDpp.fase !== "zerada") {
      candidatas.push({
        duplaId: jornada.dupla_id,
        trilha: dadosDpp.resumo.trilha,
        fase: dadosDpp.fase,
        dados: dadosDpp,
        momentos: momentosRetrospectiva(dadosDpp, {
          papel: "jovem",
          avaliacoes: avaliacoesDpp,
          visao: pdm?.visao ?? null,
        }),
      });
    }
  }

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

  const duplasEsp = duplas
    .filter(
      (
        d
      ): d is typeof d & {
        id: string;
        status: NonNullable<typeof d.status>;
      } =>
        d.id != null &&
        d.status != null &&
        d.trilha === "especialista" &&
        d.id !== jornada?.dupla_id
    )
    .sort((a, b) => (a.iniciada_em ?? "").localeCompare(b.iniciada_em ?? ""));

  for (const duplaEsp of duplasEsp) {
    const encontrosEsp = encontros.filter((e) => e.dupla_id === duplaEsp.id);
    const avaliacoesEsp = avaliacoes.filter((a) => a.dupla_id === duplaEsp.id);
    const combinadosEsp = encaminhamentos.filter(
      (c) => c.dupla_id === duplaEsp.id
    );
    const desbloqueadaEsp = retrospectivaDesbloqueada({
      trilha: "especialista",
      status: duplaEsp.status,
      iniciada_em: duplaEsp.iniciada_em,
      encerrada_em: duplaEsp.encerrada_em,
      encontros: encontrosEsp,
    });

    const dadosEsp = dadosRetrospectivaJovem({
      dupla: {
        trilha: "especialista",
        status: duplaEsp.status,
        iniciada_em: duplaEsp.iniciada_em,
        encerrada_em: duplaEsp.encerrada_em,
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
          ? [{ numero: a.encontro.numero, estrelas: a.estrelas, temas: a.temas }]
          : []
      ),
      combinados: combinadosEsp,
      // trilha especialista omite PDM e Roda da Vida
      instrumentos: [],
      pdm: null,
      desbloqueada: desbloqueadaEsp,
    });

    if (dadosEsp.fase !== "zerada") {
      candidatas.push({
        duplaId: duplaEsp.id,
        trilha: "especialista",
        fase: dadosEsp.fase,
        dados: dadosEsp,
        momentos: momentosRetrospectiva(dadosEsp, {
          papel: "jovem",
          avaliacoes: avaliacoesEsp,
          visao: null,
        }),
      });
    }
  }

  const edicao = comporEdicaoRetrospectiva(candidatas);
  if (edicao.fase === "zerada" || edicao.jornadas.length === 0) return null;

  const jornadas: RetroJornadaCarga[] = edicao.jornadas.map((j) => ({
    duplaId: j.duplaId,
    trilha: j.trilha,
    fase: j.fase,
    dados: j.dados,
    momentos: j.momentos,
  }));

  return {
    duplaId: jornadas[0].duplaId,
    papel: "jovem",
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: edicao.stories.map((s) => s.momento),
    jornadas,
    edicao,
  };
}

/** O recorte da ficha — mentor da dupla ou staff que o RLS deixa ler a
 *  dupla. O mentor DPP recebe só a média quantizada (0071), nunca a série. */
export async function carregarRetroDupla(
  id: string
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
        e.avaliacao_jovem ? [{ numero: e.numero, ...e.avaliacao_jovem }] : []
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
  const momentos = momentosRetrospectiva(dados, {
    papel,
    avaliacoes: avaliacoesVisiveis,
  });
  const jornadaItem: RetroJornadaCarga = {
    duplaId: dupla.id,
    trilha: dupla.trilha,
    fase: dados.fase,
    dados,
    momentos,
  };
  const edicao = comporEdicaoRetrospectiva([jornadaItem]);

  return {
    duplaId: dupla.id,
    papel,
    fase: edicao.fase,
    multiJornada: false,
    momentos,
    jornadas: [jornadaItem],
    edicao,
  };
}
