import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  getMeComCliente: vi.fn(),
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
  getMeComCliente: mocks.getMeComCliente,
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

import { carregarRetroJovem } from "./retrospectiva-carga";

// Fake clients: objetos distintos por leitor, como no batch real (um mint por
// pessoa). Os mocks respondem conforme a identidade do client recebido.
const clienteA = { tag: "cliente-a" } as never;
const clienteB = { tag: "cliente-b" } as never;

function duplaJovem(id: string) {
  return {
    id,
    trilha: "dpp",
    status: "ativa",
    turma: "2026.1",
    cronograma_id: "cron-1",
    iniciada_em: "2026-03-03",
    encerrada_em: null,
    motivo_encerramento: null,
    demanda: null,
    mentor_id: "mentor-1",
    mentor_nome: "Mentor Um",
    mentor_nome_social: null,
    supervisor_id: null,
    supervisor_nome: null,
  };
}

function encontrosDa(duplaId: string) {
  return [1, 2].map((numero) => ({
    id: `enc-${duplaId}-${numero}`,
    dupla_id: duplaId,
    numero,
    status: "realizado",
    data_hora: `2026-03-${numero}T19:00:00-03:00`,
    realizado_em: `2026-03-${numero}T19:00:00-03:00`,
    duracao_min: null,
    sessao_id: null,
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getCicloEventos.mockResolvedValue([]);
  mocks.getEspecialistaEventos.mockResolvedValue([]);
  mocks.getPdmDaDupla.mockResolvedValue(null);
  mocks.getPdmResumo.mockResolvedValue(null);
  mocks.getInstrumentosDaDupla.mockResolvedValue([]);
  mocks.getJovemJornada.mockResolvedValue(null);
  mocks.getJovemAvaliacoes.mockResolvedValue([]);
  mocks.getJovemEncaminhamentos.mockResolvedValue([]);
  mocks.getJovemTrilhaEsp.mockResolvedValue([]);
  mocks.getDuplaEventosStatus.mockResolvedValue([]);
  mocks.carregarContagemAtividadeRetro.mockResolvedValue(null);
  // Os doubles chaveiam pela identidade do client: se o loader misturar os
  // clients entre leitores, a carga sai com a pessoa errada e o teste quebra.
  mocks.getMeComCliente.mockImplementation(async (cliente: unknown) =>
    cliente === clienteA
      ? { id: "leitor-a", nome: "Ana A", nome_social: null }
      : { id: "leitor-b", nome: "Bia B", nome_social: null },
  );
  mocks.getJovemDuplas.mockImplementation(async (cliente?: unknown) => [
    duplaJovem(cliente === clienteA ? "dupla-a" : "dupla-b"),
  ]);
  mocks.getJovemEncontros.mockImplementation(async (cliente?: unknown) =>
    encontrosDa(cliente === clienteA ? "dupla-a" : "dupla-b"),
  );
});

describe("carregarRetroJovem com client injetado (lote)", () => {
  it("dois leitores sequenciais com clients distintos não cruzam dados", async () => {
    const retroA = await carregarRetroJovem({ cliente: clienteA });
    expect(mocks.getMe).not.toHaveBeenCalled();
    expect(mocks.getMeComCliente).toHaveBeenCalledWith(clienteA);
    expect(retroA).not.toBeNull();
    expect(retroA!.leitorId).toBe("leitor-a");
    expect(retroA!.jornadas.map((j) => j.duplaId)).toEqual(["dupla-a"]);
    expect(retroA!.jornadas[0].dados.resumo.mentoradoNome).toBe("Ana A");

    vi.clearAllMocks();
    // reaplica as implementações pós-clear (clearAllMocks mantém impls; é só
    // o histórico de chamadas que zera) e roda o segundo leitor no MESMO
    // processo — o cenário do lote.
    const retroB = await carregarRetroJovem({ cliente: clienteB });
    expect(mocks.getMe).not.toHaveBeenCalled();
    expect(mocks.getMeComCliente).toHaveBeenCalledWith(clienteB);
    expect(mocks.getMeComCliente).not.toHaveBeenCalledWith(clienteA);
    expect(mocks.getJovemDuplas).toHaveBeenCalledWith(clienteB);
    expect(mocks.getJovemDuplas).not.toHaveBeenCalledWith(clienteA);
    expect(retroB).not.toBeNull();
    expect(retroB!.leitorId).toBe("leitor-b");
    expect(retroB!.jornadas.map((j) => j.duplaId)).toEqual(["dupla-b"]);
    expect(retroB!.jornadas[0].dados.resumo.mentoradoNome).toBe("Bia B");
    // nenhuma leitura complementar recebeu o client do leitor anterior
    for (const mock of [
      mocks.getPdmDaDupla,
      mocks.getPdmResumo,
      mocks.getInstrumentosDaDupla,
      mocks.getDuplaEventosStatus,
      mocks.carregarContagemAtividadeRetro,
    ]) {
      const clientesVistos = mock.mock.calls.map((c) => c[c.length - 1]);
      expect(clientesVistos).not.toContain(clienteA);
    }
  });

  it("sem client injetado, mantém o caminho da página (getMe + sessão)", async () => {
    mocks.getMe.mockResolvedValue({
      id: "leitor-pagina",
      nome: "Ana Pagina",
      nome_social: null,
    });
    mocks.getJovemDuplas.mockResolvedValue([duplaJovem("dupla-pagina")]);
    mocks.getJovemEncontros.mockResolvedValue(encontrosDa("dupla-pagina"));

    const retro = await carregarRetroJovem();
    expect(mocks.getMe).toHaveBeenCalledTimes(1);
    expect(mocks.getMeComCliente).not.toHaveBeenCalled();
    expect(retro!.leitorId).toBe("leitor-pagina");
    expect(retro!.jornadas.map((j) => j.duplaId)).toEqual(["dupla-pagina"]);
  });
});
