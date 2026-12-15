import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import type { Trilha } from "./types";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";
import { ERRO_PERSISTIR_RECUSADO } from "./jobs-retrospectiva";
import {
  atorCoordenacao,
  codificarCursor,
  ERRO_CONFIRMACAO_PERSISTIR,
  ERRO_SOMENTE_COORDENACAO,
  executarDisparoFila,
  lerCursor,
} from "./retrospectiva-lote-fila";
import type { DependenciasChunkRetrospectiva } from "./jobs-retrospectiva";
import type { PessoaElegivelLote } from "./retrospectiva-lote";

function dadosCapitulo(): DadosRetrospectiva {
  const realizados = 4;
  return {
    inicioTurma: null,
    conversas: {
      assuntos: [{ id: "estudos", tema: "Estudos", encontros: 2, numeros: [1] }],
      persona: null,
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome: "Ana Silva",
      trilha: "dpp" as Trilha,
      status: "ativa",
      inicio: "2026-02-12",
      fim: null,
      realizados,
      total: 16,
      esperados: realizados,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 0,
      combinadosTotal: 0,
      pdm: null,
      avaliacaoJovem: null,
    },
    encontros: Array.from({ length: realizados }, (_, i) => ({
      numero: i + 1,
      data: `2026-0${Math.min(i + 2, 9)}-1${i}`,
      tema: "Estudos",
      avaliacao: null,
      trechos: [],
    })),
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

function cargaDe(): RetroCarga {
  const edicao = comporEdicaoRetrospectiva(
    [
      {
        origem: {
          duplaId: "d1",
          trilha: "dpp" as Trilha,
          status: "ativa" as const,
          iniciadaEm: "2026-02-01",
          encerradaEm: null,
        },
        dados: dadosCapitulo(),
        papel: "jovem",
      } as never,
    ],
    { leitorId: "leitor-teste", papel: "jovem" },
  );
  return {
    leitorId: "leitor-teste",
    papel: "jovem",
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((b) => ({
      origem: b.origem,
      duplaId: b.duplaId,
      trilha: b.trilha,
      fase: b.fase,
      dados: b.dados,
      momentos: b.momentos,
      minutosEmDupla: null,
    })),
  } as RetroCarga;
}

const COORD = { id: "coord-1", role: "coordenacao", ativo: true };

function depsFake() {
  const registrarCalls: Array<Parameters<RegistrarGeracao>[0]> = [];
  const registrar: RegistrarGeracao = async (entrada) => {
    registrarCalls.push(entrada);
    return { id: `ger-${registrarCalls.length}` };
  };
  const carregarCargaPessoa = vi.fn(
    async (pessoa: PessoaElegivelLote): Promise<RetroCarga | null> =>
      pessoa.pessoaId === "p1-jovem" ? cargaDe() : null,
  );
  const deps: DependenciasChunkRetrospectiva = {
    montarUniverso: async () => [
      { pessoaId: "p1-jovem", papel: "jovem" },
      { pessoaId: "p2-jovem", papel: "jovem" },
    ],
    carregarCargaPessoa,
    registrar,
  };
  return { deps, registrarCalls, carregarCargaPessoa };
}

let infoSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
  vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "");
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("atorCoordenacao", () => {
  it("só o papel primário coordenacao ativo passa", () => {
    expect(atorCoordenacao(COORD)).toEqual({ ok: true, atorId: "coord-1" });
    expect(atorCoordenacao({ ...COORD, role: "mentor_dpp" })).toEqual({ ok: false });
    expect(atorCoordenacao({ ...COORD, role: "mentorado" })).toEqual({ ok: false });
    expect(atorCoordenacao({ ...COORD, ativo: false })).toEqual({ ok: false });
    expect(atorCoordenacao(null)).toEqual({ ok: false });
    expect(atorCoordenacao(undefined)).toEqual({ ok: false });
  });
});

describe("executarDisparoFila", () => {
  it("não-coordenação é barrado antes de qualquer carga", async () => {
    const { deps, carregarCargaPessoa, registrarCalls } = depsFake();
    const r = await executarDisparoFila(
      { modo: "dry-run" },
      { id: "mentor-1", role: "mentor_dpp", ativo: true },
      deps,
    );
    expect(r).toEqual({ ok: false, error: ERRO_SOMENTE_COORDENACAO });
    expect(carregarCargaPessoa).not.toHaveBeenCalled();
    expect(registrarCalls).toHaveLength(0);
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it("dry-run da coordenação não chama o registrar e audita o ator", async () => {
    const { deps, registrarCalls } = depsFake();
    const r = await executarDisparoFila(
      { modo: "dry-run", limite: 1 },
      COORD,
      deps,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resultado.contadores).toMatchObject({
      processados: 1,
      comCarga: 1,
      versaoCriada: 0,
    });
    expect(registrarCalls).toHaveLength(0);
    const log = infoSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(log).toContain("retrospectiva-lote-disparo");
    expect(log).toContain("ator=coord-1");
    expect(log).toContain("modo=dry-run");
    // nenhum id de leitor nem cursor cru no registro de disparo
    expect(log).not.toContain("p1-jovem");
    expect(log).not.toContain("p2-jovem");
    expect(log).toContain("temProximo=true");
  });

  it("persistir sem confirmação explícita é recusado sem rodar", async () => {
    const { deps, carregarCargaPessoa, registrarCalls } = depsFake();
    vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "1");
    const r = await executarDisparoFila(
      { modo: "persistir", confirmado: false },
      COORD,
      deps,
    );
    expect(r).toEqual({ ok: false, error: ERRO_CONFIRMACAO_PERSISTIR });
    expect(carregarCargaPessoa).not.toHaveBeenCalled();
    expect(registrarCalls).toHaveLength(0);
  });

  it("persistir confirmado mas sem a flag de janela é recusado igual", async () => {
    const { deps, carregarCargaPessoa, registrarCalls } = depsFake();
    const r = await executarDisparoFila(
      { modo: "persistir", confirmado: true },
      COORD,
      deps,
    );
    expect(r).toEqual({ ok: false, error: ERRO_PERSISTIR_RECUSADO });
    expect(carregarCargaPessoa).not.toHaveBeenCalled();
    expect(registrarCalls).toHaveLength(0);
  });

  it("confirmado + flag: persiste e audita modo=persistir", async () => {
    vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "1");
    const { deps, registrarCalls } = depsFake();
    const r = await executarDisparoFila(
      { modo: "persistir", confirmado: true, limite: 1 },
      COORD,
      deps,
    );
    expect(r.ok).toBe(true);
    expect(registrarCalls).toHaveLength(1);
    expect(registrarCalls[0].leitor).toBe("p1-jovem");
    const log = infoSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(log).toContain("modo=persistir");
    // o log de disparo em si não carrega o id do leitor (o registrar é interno)
    expect(log).not.toContain("p1-jovem");
  });
});

describe("cursor opaco", () => {
  it("roundtrip preserva o cursor e o token não expõe o id cru", () => {
    const token = codificarCursor("p1-jovem");
    expect(token).not.toContain("p1-jovem");
    expect(lerCursor(token)).toEqual({ ok: true, cursor: "p1-jovem" });
    expect(lerCursor(null)).toEqual({ ok: true, cursor: null });
    expect(lerCursor("")).toEqual({ ok: true, cursor: null });
  });

  it("token adulterado ou expirado é rejeitado", () => {
    const token = codificarCursor("p1-jovem");
    const adulterado = `${token.slice(0, -2)}aa`;
    expect(lerCursor(adulterado).ok).toBe(false);
    expect(lerCursor("lixo").ok).toBe(false);
  });
});
