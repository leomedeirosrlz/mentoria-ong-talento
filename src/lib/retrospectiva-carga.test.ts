import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  getCicloEventos: vi.fn(),
  getDupla: vi.fn(),
  getEspecialistaEventos: vi.fn(),
  getMinhasDuplas: vi.fn(),
  getAvaliacaoMediaDpp: vi.fn(),
  getJovemAvaliacoes: vi.fn(),
  getEncerramentoDaDupla: vi.fn(),
  getJovemDuplas: vi.fn(),
  getJovemEncaminhamentos: vi.fn(),
  getJovemEncontros: vi.fn(),
  getJovemJornada: vi.fn(),
  getJovemTrilhaEsp: vi.fn(),
  getPdmDaDupla: vi.fn(),
  getPdmResumo: vi.fn(),
  getInstrumentosDaDupla: vi.fn(),
  getDuplaEventosStatus: vi.fn(),
  carregarContagemAtividadeRetro: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("./queries", () => ({
  getMe: mocks.getMe,
  getCicloEventos: mocks.getCicloEventos,
  getDupla: mocks.getDupla,
  getEspecialistaEventos: mocks.getEspecialistaEventos,
  getMinhasDuplas: mocks.getMinhasDuplas,
}));
vi.mock("./queries-avaliacao", () => ({
  getAvaliacaoMediaDpp: mocks.getAvaliacaoMediaDpp,
  getJovemAvaliacoes: mocks.getJovemAvaliacoes,
}));
vi.mock("./queries-encerramento", () => ({
  getEncerramentoDaDupla: mocks.getEncerramentoDaDupla,
}));
vi.mock("./queries-jovem", () => ({
  getJovemDuplas: mocks.getJovemDuplas,
  getJovemEncaminhamentos: mocks.getJovemEncaminhamentos,
  getJovemEncontros: mocks.getJovemEncontros,
  getJovemJornada: mocks.getJovemJornada,
  getJovemTrilhaEsp: mocks.getJovemTrilhaEsp,
}));
vi.mock("./queries-pdm", () => ({
  getPdmDaDupla: mocks.getPdmDaDupla,
  getPdmResumo: mocks.getPdmResumo,
}));
vi.mock("./forms/queries", () => ({
  getInstrumentosDaDupla: mocks.getInstrumentosDaDupla,
}));
vi.mock("./queries-dupla-eventos", () => ({
  getDuplaEventosStatus: mocks.getDuplaEventosStatus,
}));
vi.mock("./retrospectiva-atividade-carga", () => ({
  carregarContagemAtividadeRetro: mocks.carregarContagemAtividadeRetro,
}));

import { carregarRetroJovem, carregarRetroMentor } from "./retrospectiva-carga";
import {
  montarEntradaDaCarga,
  montarSequenciaDaEdicao,
} from "./retrospectiva-edicao-cenas";

const CRONOGRAMA = [
  {
    id: "ev-1",
    cronograma_id: "cron-1",
    tipo: "encontro",
    numero: 1,
    data: "2026-01-06",
    data_fim: null,
    status: "pendente",
    observacao: null,
    ordem: 1,
    titulo: "Encontro 1",
    fase: null,
    instrumentos: [],
  },
  {
    id: "ev-2",
    cronograma_id: "cron-1",
    tipo: "encontro",
    numero: 2,
    data: "2026-01-13",
    data_fim: null,
    status: "pendente",
    observacao: null,
    ordem: 2,
    titulo: "Encontro 2",
    fase: null,
    instrumentos: [],
  },
];

const encontroRealizado = (
  id: string,
  duplaId: string,
  numero: number,
  data: string,
  extra: { duracaoMin?: number | null; sessaoId?: string | null } = {},
) => ({
  id,
  dupla_id: duplaId,
  numero,
  status: "realizado",
  data_hora: `${data}T19:00:00-03:00`,
  realizado_em: `${data}T19:00:00-03:00`,
  duracao_min: extra.duracaoMin ?? null,
  sessao_id: extra.sessaoId ?? null,
});

function jovemDupla(
  id: string,
  status: string,
  iniciada: string,
  encerrada: string | null = null,
) {
  return {
    id,
    trilha: "dpp",
    status,
    turma: "2026.1",
    cronograma_id: "cron-1",
    iniciada_em: iniciada,
    encerrada_em: encerrada,
    motivo_encerramento: null,
    demanda: null,
    mentor_id: "mentor-1",
    mentor_nome: "Mentor Um",
    mentor_nome_social: null,
    supervisor_id: null,
    supervisor_nome: null,
  };
}

function duplaDeMentor(id: string, mentorId = "mentor-1", realizados = 2) {
  return {
    id,
    trilha: "dpp",
    status: "ativa",
    turma: "2026.1",
    cronograma_id: "cron-1",
    iniciada_em: "2026-03-03",
    encerrada_em: null,
    mentor: { id: mentorId, nome: "Mentor Um", nome_social: null },
    mentorado: {
      id: `mdo-${id}`,
      nome: `Ana Secreta ${id}`,
      nome_social: null,
    },
    encontros: Array.from({ length: realizados }, (_, i) => ({
      id: `enc-${id}-${i + 1}`,
      dupla_id: id,
      numero: i + 1,
      status: "realizado",
      data_hora: `2026-03-${String(3 + i * 7).padStart(2, "0")}T19:00:00-03:00`,
      realizado_em: `2026-03-${String(3 + i * 7).padStart(2, "0")}T19:00:00-03:00`,
      registro: {
        tema: `Tema ${i + 1}`,
        avaliacao: "boa",
        observacoes: "observacao interna",
        reflexoes: "reflexao interna",
        atividades: [],
        dificuldade: null,
        proximo_passo: null,
      },
    })),
    encaminhamentos: [],
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCicloEventos.mockResolvedValue(CRONOGRAMA);
  mocks.getEspecialistaEventos.mockResolvedValue([]);
  mocks.getEncerramentoDaDupla.mockResolvedValue(null);
  mocks.getAvaliacaoMediaDpp.mockResolvedValue(null);
  mocks.getPdmDaDupla.mockResolvedValue(null);
  mocks.getPdmResumo.mockResolvedValue(null);
  mocks.getInstrumentosDaDupla.mockResolvedValue([]);
  mocks.getDuplaEventosStatus.mockResolvedValue([]);
  mocks.carregarContagemAtividadeRetro.mockResolvedValue(null);
});

describe("carregarRetroJovem", () => {
  it("agrega DPP de rematch + corrente como capítulos, com transição e sem duplicar encontros", async () => {
    mocks.getMe.mockResolvedValue({
      id: "leitor-jovem",
      nome: "Ana Lima",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([
      jovemDupla("dpp-atual", "ativa", "2026-03-10"),
      jovemDupla("dpp-antiga", "encerrada", "2026-01-06", "2026-03-01"),
    ]);
    mocks.getJovemJornada.mockResolvedValue({
      dupla_id: "dpp-atual",
      cronograma: [
        {
          numero: 1,
          data: "2026-03-10",
          tipo: "encontro",
          fase: null,
          instrumentos: [],
        },
      ],
      instrumentos: [],
      avaliacao_360: [],
      retrospectiva: {
        desbloqueada: false,
        encontros: [
          { numero: 1, data: "2026-03-10", tema: "Vínculo" },
          { numero: 2, data: "2026-03-17", tema: "Sonhos" },
        ],
      },
    });
    mocks.getJovemEncontros.mockResolvedValue([
      encontroRealizado("enc-a1", "dpp-antiga", 1, "2026-01-13"),
      encontroRealizado("enc-a2", "dpp-antiga", 2, "2026-01-20"),
      encontroRealizado("enc-c1", "dpp-atual", 1, "2026-03-10"),
      encontroRealizado("enc-c2", "dpp-atual", 2, "2026-03-17"),
    ]);
    mocks.getJovemAvaliacoes.mockResolvedValue([]);
    mocks.getJovemEncaminhamentos.mockResolvedValue([]);
    mocks.getJovemTrilhaEsp.mockResolvedValue([]);

    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.leitorId).toBe("leitor-jovem");
    expect(retro!.papel).toBe("jovem");
    expect(retro!.multiJornada).toBe(true);
    expect(retro!.jornadas.map((j) => j.duplaId)).toEqual([
      "dpp-antiga",
      "dpp-atual",
    ]);
    // 2 encontros por dupla, números repetidos pelo rematch — a soma é de
    // fatos distintos, sem colapsar nem dobrar
    expect(retro!.edicao.totais.realizados).toBe(4);
    const encontrosTimeline = retro!.edicao.timeline.filter(
      (e) => e.tipo === "encontro",
    );
    expect(encontrosTimeline).toHaveLength(4);
    expect(new Set(encontrosTimeline.map((e) => e.chave)).size).toBe(4);
    expect(
      retro!.edicao.timeline.find((e) => e.tipo === "transicao_dupla"),
    ).toMatchObject({
      deDuplaId: "dpp-antiga",
      paraDuplaId: "dpp-atual",
    });
    // origem estável por capítulo
    expect(retro!.jornadas[0].origem).toMatchObject({
      duplaId: "dpp-antiga",
      trilha: "dpp",
      status: "encerrada",
    });
    // a dupla rica da RPC traz temas; a anterior degrada com tema null
    // (registros não são legíveis pela jovem — sem SQL novo nesta fatia)
    const antiga = retro!.jornadas.find((j) => j.duplaId === "dpp-antiga")!;
    const atual = retro!.jornadas.find((j) => j.duplaId === "dpp-atual")!;
    expect(atual.dados.encontros[0].tema).toBe("Vínculo");
    expect(antiga.dados.encontros[0].tema).toBeNull();
    // a RPC de instrumentos foi chamada só para a dupla fora da jovem_jornada
    expect(mocks.getInstrumentosDaDupla).toHaveBeenCalledTimes(1);
    expect(mocks.getInstrumentosDaDupla).toHaveBeenCalledWith(
      "dpp-antiga",
      undefined,
    );
  });

  it("retorna null quando não há nenhum encontro realizado", async () => {
    mocks.getMe.mockResolvedValue({
      id: "j-1",
      nome: "Ana",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([
      jovemDupla("dpp-1", "ativa", "2026-06-01"),
    ]);
    mocks.getJovemJornada.mockResolvedValue(null);
    mocks.getJovemEncontros.mockResolvedValue([]);
    mocks.getJovemAvaliacoes.mockResolvedValue([]);
    mocks.getJovemEncaminhamentos.mockResolvedValue([]);
    mocks.getJovemTrilhaEsp.mockResolvedValue([]);

    expect(await carregarRetroJovem()).toBeNull();
  });

  it("dupla ativa no 13º com realizados entra como capítulo parcial, mesmo com a flag antiga da RPC em false", async () => {
    mocks.getMe.mockResolvedValue({
      id: "leitor-jovem",
      nome: "Ana Lima",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([
      jovemDupla("dpp-13", "ativa", "2026-03-10"),
    ]);
    const encs = Array.from({ length: 13 }, (_, i) =>
      encontroRealizado(
        `enc-13-${i + 1}`,
        "dpp-13",
        i + 1,
        `2026-03-${String(10 + i).padStart(2, "0")}`,
      ),
    );
    mocks.getJovemJornada.mockResolvedValue({
      dupla_id: "dpp-13",
      cronograma: [],
      instrumentos: [],
      avaliacao_360: [],
      retrospectiva: {
        desbloqueada: false,
        encontros: encs.map((e) => ({
          numero: e.numero,
          data: e.realizado_em,
          tema: `Tema ${e.numero}`,
        })),
      },
    });
    mocks.getJovemEncontros.mockResolvedValue(encs);
    mocks.getJovemAvaliacoes.mockResolvedValue([]);
    mocks.getJovemEncaminhamentos.mockResolvedValue([]);
    mocks.getJovemTrilhaEsp.mockResolvedValue([]);

    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.fase).toBe("parcial");
    expect(retro!.jornadas[0]?.dados.desbloqueada).toBe(true);
    expect(retro!.edicao.jornadas).toHaveLength(1);
  });

  it("anexa o ledger de eventos filtrado por dupla — um capítulo nunca lê o outro", async () => {
    mocks.getMe.mockResolvedValue({
      id: "leitor-jovem",
      nome: "Ana Lima",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([
      jovemDupla("dpp-atual", "ativa", "2026-03-10"),
      jovemDupla("dpp-antiga", "encerrada", "2026-01-06", "2026-03-01"),
    ]);
    mocks.getJovemJornada.mockResolvedValue({
      dupla_id: "dpp-atual",
      cronograma: [],
      instrumentos: [],
      avaliacao_360: [],
      retrospectiva: {
        desbloqueada: false,
        encontros: [
          { numero: 1, data: "2026-03-10", tema: "Vínculo" },
          { numero: 2, data: "2026-03-17", tema: "Sonhos" },
        ],
      },
    });
    mocks.getJovemEncontros.mockResolvedValue([
      encontroRealizado("enc-a1", "dpp-antiga", 1, "2026-01-13"),
      encontroRealizado("enc-a2", "dpp-antiga", 2, "2026-01-20"),
      encontroRealizado("enc-c1", "dpp-atual", 1, "2026-03-10"),
      encontroRealizado("enc-c2", "dpp-atual", 2, "2026-03-17"),
    ]);
    mocks.getJovemAvaliacoes.mockResolvedValue([]);
    mocks.getJovemEncaminhamentos.mockResolvedValue([]);
    mocks.getJovemTrilhaEsp.mockResolvedValue([]);
    mocks.getDuplaEventosStatus.mockResolvedValue([
      { dupla_id: "dpp-antiga", tipo: "status", de: "ativa", para: "pausada", em: "2026-02-01T10:00:00Z" },
      { dupla_id: "dpp-antiga", tipo: "status", de: "pausada", para: "ativa", em: "2026-02-15T10:00:00Z" },
      { dupla_id: "dpp-atual", tipo: "status", de: "ativa", para: "pausada", em: "2026-04-01T10:00:00Z" },
    ]);

    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    // leitura em lote, uma única vez, com as duas duplas
    expect(mocks.getDuplaEventosStatus).toHaveBeenCalledTimes(1);
    expect(mocks.getDuplaEventosStatus).toHaveBeenCalledWith(
      expect.arrayContaining(["dpp-antiga", "dpp-atual"]),
      undefined,
    );
    const antiga = retro!.jornadas.find((j) => j.duplaId === "dpp-antiga")!;
    const atual = retro!.jornadas.find((j) => j.duplaId === "dpp-atual")!;
    expect(antiga.eventosDupla).toHaveLength(2);
    expect(atual.eventosDupla).toHaveLength(1);
    expect(
      antiga.eventosDupla!.every((e) => e.dupla_id === "dpp-antiga"),
    ).toBe(true);
    expect(
      atual.eventosDupla!.every((e) => e.dupla_id === "dpp-atual"),
    ).toBe(true);
  });
});

describe("carregarRetroMentor", () => {
  beforeEach(() => {
    mocks.getMe.mockResolvedValue({
      id: "mentor-1",
      nome: "Mentor Um",
      nome_social: null,
    });
  });

  it.each([
    { n: 1, multi: false },
    { n: 2, multi: true },
    { n: 3, multi: true },
  ])("agrega $n dupla(s) do mentor como capítulos", async ({ n, multi }) => {
    const duplas = Array.from({ length: n }, (_, i) =>
      duplaDeMentor(`d-${i + 1}`),
    );
    // uma dupla supervisionada (outro mentor) nunca entra na edição dele
    duplas.push(duplaDeMentor("supervisionada", "outro-mentor"));
    mocks.getMinhasDuplas.mockResolvedValue(duplas);

    const retro = await carregarRetroMentor();
    expect(retro).not.toBeNull();
    expect(retro!.leitorId).toBe("mentor-1");
    expect(retro!.papel).toBe("mentor");
    expect(retro!.jornadas).toHaveLength(n);
    expect(retro!.multiJornada).toBe(multi);
    expect(retro!.edicao.totais.realizados).toBe(2 * n);
    expect(retro!.jornadas.some((j) => j.duplaId === "supervisionada")).toBe(
      false,
    );
    // cada capítulo tem origem estável; nenhum expõe nome de jovem
    for (const jornada of retro!.jornadas) {
      expect(jornada.origem.duplaId).toBe(jornada.duplaId);
      expect(jornada.origem.trilha).toBe("dpp");
    }
  });

  it("não vaza nome da jovem nem notas internas em nenhum bloco/story/cartão", async () => {
    mocks.getMinhasDuplas.mockResolvedValue([
      duplaDeMentor("d-1"),
      duplaDeMentor("d-2"),
    ]);

    const retro = await carregarRetroMentor();
    expect(retro).not.toBeNull();
    const texto = JSON.stringify(retro);
    expect(texto).not.toContain("Ana Secreta");
    expect(texto).not.toContain("observacao interna");
    expect(texto).not.toContain("reflexao interna");
    for (const jornada of retro!.edicao.jornadas) {
      expect(jornada.mentoradoNome).toBeNull();
      expect(jornada.papel).toBe("mentor");
    }
    const capa = retro!.edicao.stories.find((s) => s.momento.tipo === "capa");
    const fin = retro!.edicao.stories.find((s) => s.momento.tipo === "final");
    expect(capa?.momento).toMatchObject({ jovem: null });
    expect(fin?.momento).toMatchObject({ jovem: null });
  });

  it("retorna null sem duplas próprias ou sem encontros", async () => {
    mocks.getMinhasDuplas.mockResolvedValue([]);
    expect(await carregarRetroMentor()).toBeNull();

    mocks.getMinhasDuplas.mockResolvedValue([
      duplaDeMentor("d-1", "mentor-1", 0),
    ]);
    expect(await carregarRetroMentor()).toBeNull();
  });
});


describe("FD-3 — fonte completa atravessa a carga até os fatos", () => {
  function capituloJovemCompleto() {
    mocks.getMe.mockResolvedValue({
      id: "leitor-jovem",
      nome: "Ana Lima",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([
      jovemDupla("dpp-1", "ativa", "2026-02-02"),
    ]);
    mocks.getJovemJornada.mockResolvedValue({
      dupla_id: "dpp-1",
      cronograma: [],
      instrumentos: [],
      avaliacao_360: [],
      retrospectiva: {
        desbloqueada: false,
        encontros: [1, 2, 3, 4].map((numero) => ({
          numero,
          data: `2026-02-0${numero + 1}`,
          tema: `Tema ${numero}`,
        })),
      },
    });
    mocks.getJovemEncontros.mockResolvedValue(
      [1, 2, 3, 4].map((numero) =>
        encontroRealizado(
          `enc-${numero}`,
          "dpp-1",
          numero,
          `2026-02-0${numero + 1}`,
          { duracaoMin: 60 },
        ),
      ),
    );
    mocks.getJovemAvaliacoes.mockResolvedValue([
      {
        id: "av-1",
        dupla_id: "dpp-1",
        encontro_id: "enc-1",
        estrelas: 5,
        sentimento: "animado",
        avancei: "sim",
        temas: ["Estudos"],
        encontro: { numero: 1, realizado_em: "2026-02-03T19:00:00-03:00" },
      },
      {
        id: "av-2",
        dupla_id: "dpp-1",
        encontro_id: "enc-2",
        estrelas: 4,
        sentimento: "animado",
        avancei: "um_pouco",
        temas: ["Estudos"],
        encontro: { numero: 2, realizado_em: "2026-02-04T19:00:00-03:00" },
      },
    ]);
    mocks.getJovemEncaminhamentos.mockResolvedValue([]);
    mocks.getJovemTrilhaEsp.mockResolvedValue([]);
  }

  it("minutos das sessões resolvem horas_de_encontro no caminho de superfície uma única vez", async () => {
    capituloJovemCompleto();
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    // plumbing na carga
    expect(retro!.jornadas[0].minutosEmDupla).toBe(240);
    expect(retro!.jornadas[0].turma).toBe("2026.1");

    // aceite (spec 034): os minutos viram o destaque de horas do capítulo
    // e a fala de tempo da Liza sai, sem texto técnico nem duplicação.
    const { conectores, cenas } = montarSequenciaDaEdicao(retro!);
    expect(
      cenas.filter((c) => c.tipo === "momento" && c.momento.tipo === "horas"),
    ).toMatchObject([{ indiceCapitulo: 0, momento: { minutos: 240 } }]);
    expect(conectores.some((c) => c.texto.includes("4 horas"))).toBe(false);
    expect(conectores.some((c) => c.texto.includes("{{"))).toBe(false);

    // e o fato tempo:total chega à entrada factual da edição
    const entrada = montarEntradaDaCarga(retro!, "2026-03-01T12:00:00Z");
    const tempo = Object.values(entrada.fatos).find(
      (fato) => fato.ref === "tempo:total",
    );
    expect(tempo?.valores.minutos).toBe(240);
    expect(tempo?.valores.legivel).toBe("4 horas");
  });

  it("atividade e detalhe de avaliação chegam a montarEntradaEdicao", async () => {
    capituloJovemCompleto();
    mocks.carregarContagemAtividadeRetro.mockResolvedValue({
      visitas: [
        "2026-02-02T10:00:00Z",
        "2026-02-09T10:00:00Z",
        "2026-02-16T10:00:00Z",
      ],
      materiais: 5,
      mensagensLiza: 7,
    });
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].atividade?.mensagensLiza).toBe(7);
    expect(retro!.jornadas[0].avaliacoes).toHaveLength(2);

    const entrada = montarEntradaDaCarga(retro!, "2026-03-01T12:00:00Z");
    const fatos = Object.values(entrada.fatos);
    const liza = fatos.find((fato) => fato.ref === "liza:mensagens");
    expect(liza?.valores.quantidade).toBe(7);
    const materiais = fatos.find((fato) => fato.ref === "atividade:materiais");
    expect(materiais?.valores.quantidade).toBe(5);
    const semanas = fatos.find((fato) => fato.ref === "atividade:semanas");
    expect(semanas?.valores.quantidade).toBe(3);
    const avaliacao = fatos.find((fato) => fato.ref === "avaliacao:resumo");
    expect(avaliacao).toBeDefined();
    // detalhe de avaliação que a composição espera: sentimentos e avancei
    // agregados das linhas que atravessaram a carga
    expect(avaliacao?.valores.sentimentos_top).toBe("animado:2");
    expect(avaliacao?.valores.pct_avancei_sim).toBe(50);
  });

  it("degradação: sessão sem duração não emite tempo:total e omite a fala de duração", async () => {
    capituloJovemCompleto();
    // uma sessão sem duracao_min derruba o total pela régua do legado —
    // nunca se inventa 60min
    mocks.getJovemEncontros.mockResolvedValue([
      encontroRealizado("enc-1", "dpp-1", 1, "2026-02-03", { duracaoMin: 60 }),
      encontroRealizado("enc-2", "dpp-1", 2, "2026-02-04", { duracaoMin: 60 }),
      encontroRealizado("enc-3", "dpp-1", 3, "2026-02-05", { duracaoMin: null }),
      encontroRealizado("enc-4", "dpp-1", 4, "2026-02-06", { duracaoMin: 60 }),
    ]);
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].minutosEmDupla).toBeNull();

    const entrada = montarEntradaDaCarga(retro!, "2026-03-01T12:00:00Z");
    expect(
      Object.values(entrada.fatos).some((fato) => fato.ref === "tempo:total"),
    ).toBe(false);
    expect(
      Object.values(entrada.fatos).some((fato) =>
        fato.ref.startsWith("atividade:"),
      ),
    ).toBe(false);

    const { conectores } = montarSequenciaDaEdicao(retro!);
    const corpo = conectores.find(
      (c) => c.juncao === "corpo" && c.indiceCapitulo === 0,
    );
    expect(corpo).toBeUndefined();
    expect(conectores.map(c => c.texto).join(" ")).not.toMatch(/\d+ (horas?|minutos?)/);
  });

  it("sessão combinada conta uma vez só — mesmo sessao_id não dobra minutos", async () => {
    capituloJovemCompleto();
    mocks.getJovemEncontros.mockResolvedValue([
      encontroRealizado("enc-1", "dpp-1", 1, "2026-02-03", {
        duracaoMin: 90,
        sessaoId: "sessao-1",
      }),
      encontroRealizado("enc-2", "dpp-1", 2, "2026-02-03", {
        duracaoMin: 90,
        sessaoId: "sessao-1",
      }),
      encontroRealizado("enc-3", "dpp-1", 3, "2026-02-05", { duracaoMin: 60 }),
      encontroRealizado("enc-4", "dpp-1", 4, "2026-02-06", { duracaoMin: 60 }),
    ]);
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].minutosEmDupla).toBe(210);
  });

  it("falha do loader de atividade degrada sem quebrar a carga", async () => {
    capituloJovemCompleto();
    mocks.carregarContagemAtividadeRetro.mockRejectedValue(
      new Error("postgrest fora"),
    );
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].atividade ?? null).toBeNull();
  });

  it("visão do PDM atravessa na carga da jovem e vira fato pdm:visao", async () => {
    capituloJovemCompleto();
    mocks.getPdmDaDupla.mockResolvedValue({ visao: "Ser médica em 2030" });
    const retro = await carregarRetroJovem();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].visao).toBe("Ser médica em 2030");
    const entrada = montarEntradaDaCarga(retro!, "2026-03-01T12:00:00Z");
    const visao = Object.values(entrada.fatos).find(
      (fato) => fato.ref === "pdm:visao",
    );
    expect(visao?.valores.texto).toBe("Ser médica em 2030");
  });

  it("mentor: minutos atravessam na carga dele; atividade não tem caminho legado e fica ausente", async () => {
    mocks.getMe.mockResolvedValue({
      id: "mentor-1",
      nome: "Mentor Um",
      nome_social: null,
    });
    const dupla = duplaDeMentor("d-1");
    dupla.encontros = dupla.encontros.map((encontro) => ({
      ...encontro,
      duracao_min: 75,
    }));
    mocks.getMinhasDuplas.mockResolvedValue([dupla]);

    const retro = await carregarRetroMentor();
    expect(retro).not.toBeNull();
    expect(retro!.jornadas[0].minutosEmDupla).toBe(150);
    expect(retro!.jornadas[0].atividade ?? null).toBeNull();
    expect(retro!.jornadas[0].turma).toBe("2026.1");
    // e as horas viram destaque no caminho do mentor também
    const { conectores, cenas } = montarSequenciaDaEdicao(retro!);
    const falas = conectores.map(c => c.texto).join(" ");
    expect(
      cenas.find((c) => c.tipo === "momento" && c.momento.tipo === "horas"),
    ).toMatchObject({ momento: { minutos: 150 } });
    expect(falas).not.toMatch(/2 horas e 30 minutos/);
    expect(falas).not.toContain("{{");
  });
});
