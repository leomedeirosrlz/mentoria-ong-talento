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

import { carregarRetroJovem, carregarRetroMentor } from "./retrospectiva-carga";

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
) => ({
  id,
  dupla_id: duplaId,
  numero,
  status: "realizado",
  data_hora: `${data}T19:00:00-03:00`,
  realizado_em: `${data}T19:00:00-03:00`,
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
    expect(mocks.getInstrumentosDaDupla).toHaveBeenCalledWith("dpp-antiga");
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
