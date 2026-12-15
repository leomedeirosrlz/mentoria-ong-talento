import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import type { Trilha } from "./types";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";
import type { JobContext } from "./jobs";
import {
  executarChunkPeloContexto,
  executarChunkRetrospectiva,
  rodarRetrospectivaRascunhos,
  type DependenciasChunkRetrospectiva,
} from "./jobs-retrospectiva";
import type { PessoaElegivelLote } from "./retrospectiva-lote";

function dadosCapitulo(realizados = 4): DadosRetrospectiva {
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

function cargaDe(papel: "jovem" | "mentor"): RetroCarga {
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
        papel,
      } as never,
    ],
    { leitorId: "leitor-teste", papel },
  );
  return {
    leitorId: "leitor-teste",
    papel,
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

const UNIVERSO: PessoaElegivelLote[] = [
  { pessoaId: "p1-jovem", papel: "jovem" },
  { pessoaId: "p2-mentor", papel: "mentor" },
  { pessoaId: "p3-jovem", papel: "jovem" },
];

function depsFake() {
  const registrarCalls: Array<Parameters<RegistrarGeracao>[0]> = [];
  const porHash = new Map<string, string>();
  let seq = 0;
  const registrar: RegistrarGeracao = async (entrada) => {
    registrarCalls.push(entrada);
    const existente = porHash.get(entrada.fontesHash);
    if (existente) return { id: null };
    const id = `ger-${++seq}`;
    porHash.set(entrada.fontesHash, id);
    return { id };
  };
  const carregarCargaPessoa = vi.fn(
    async (pessoa: PessoaElegivelLote): Promise<RetroCarga | null> => {
      if (pessoa.pessoaId === "p2-mentor") {
        throw new Error("sessao_efemera: mint falhou");
      }
      if (pessoa.pessoaId === "p3-jovem") return null;
      return cargaDe(pessoa.papel === "mentor" ? "mentor" : "jovem");
    },
  );
  const deps: DependenciasChunkRetrospectiva = {
    montarUniverso: async () => UNIVERSO,
    carregarCargaPessoa,
    registrar,
  };
  return { deps, registrar, registrarCalls, carregarCargaPessoa };
}

const GERADO_EM = "2026-06-01T12:00:00.000Z";

beforeEach(() => {
  vi.unstubAllEnvs();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("executarChunkRetrospectiva", () => {
  it("dry-run (padrão) monta sem chamar o registrar e isola a falha de mint", async () => {
    const { deps, registrarCalls } = depsFake();
    const r = await executarChunkRetrospectiva(
      { modo: "dry-run", geradoEm: GERADO_EM },
      deps,
    );
    expect(r.ok).toBe(true);
    expect(registrarCalls).toHaveLength(0);
    expect(r.contadores).toMatchObject({
      elegiveis: 3,
      processados: 3,
      comCarga: 1,
      semCarga: 1,
      falhasMint: 1,
      falhasCarga: 0,
      rascunhosOk: 1,
      versaoCriada: 0,
    });
    expect(r.proximoCursor).toBeNull();
  });

  it("cursor encadeia chunks sem repetir nem pular ninguém", async () => {
    const { deps } = depsFake();
    const c1 = await executarChunkRetrospectiva(
      { modo: "dry-run", limite: 1, geradoEm: GERADO_EM },
      deps,
    );
    expect(c1.contadores.processados).toBe(1);
    expect(c1.contadores.comCarga).toBe(1);
    expect(c1.proximoCursor).toBe("p1-jovem");

    const c2 = await executarChunkRetrospectiva(
      { modo: "dry-run", limite: 1, cursor: c1.proximoCursor, geradoEm: GERADO_EM },
      deps,
    );
    // o chunk do mentor: mint falha isolado, o lote não derruba
    expect(c2.contadores).toMatchObject({ processados: 1, falhasMint: 1 });
    expect(c2.proximoCursor).toBe("p2-mentor");

    const c3 = await executarChunkRetrospectiva(
      { modo: "dry-run", limite: 1, cursor: c2.proximoCursor, geradoEm: GERADO_EM },
      deps,
    );
    expect(c3.contadores).toMatchObject({ processados: 1, semCarga: 1 });
    expect(c3.proximoCursor).toBeNull();
  });

  it("persistir duas vezes com as mesmas fontes: a 2ª é no-op por hash", async () => {
    const { deps } = depsFake();
    const soJovem = {
      ...deps,
      montarUniverso: async () => [UNIVERSO[0]],
    };
    const r1 = await executarChunkRetrospectiva(
      { modo: "persistir", geradoEm: GERADO_EM },
      soJovem,
    );
    expect(r1.contadores).toMatchObject({ versaoCriada: 1, semAlteracao: 0 });
    const r2 = await executarChunkRetrospectiva(
      { modo: "persistir", geradoEm: GERADO_EM },
      soJovem,
    );
    expect(r2.contadores).toMatchObject({ versaoCriada: 0, semAlteracao: 1 });
  });
});

describe("gate de persistência (confirm + env)", () => {
  const ctx = (extra: Partial<JobContext>): JobContext => ({
    hoje: "2026-12-15",
    confirm: false,
    ...extra,
  });

  it("persistir sem confirm é recusado e nada roda", async () => {
    const { deps, registrarCalls, carregarCargaPessoa } = depsFake();
    const r = await executarChunkPeloContexto(
      ctx({ modo: "persistir", confirm: false }),
      deps,
    );
    expect(r.ok).toBe(false);
    expect(r.erro).toContain("persistir recusado");
    expect(carregarCargaPessoa).not.toHaveBeenCalled();
    expect(registrarCalls).toHaveLength(0);
  });

  it("persistir com confirm mas sem env de janela é recusado igual", async () => {
    vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "");
    const { deps, registrarCalls, carregarCargaPessoa } = depsFake();
    const r = await executarChunkPeloContexto(
      ctx({ modo: "persistir", confirm: true }),
      deps,
    );
    expect(r.ok).toBe(false);
    expect(r.erro).toContain("persistir recusado");
    expect(carregarCargaPessoa).not.toHaveBeenCalled();
    expect(registrarCalls).toHaveLength(0);
  });

  it("com confirm + env, persiste; JobResult não carrega cursor nem ids", async () => {
    vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "1");
    const { deps } = depsFake();
    const r = await rodarRetrospectivaRascunhos(
      ctx({ modo: "persistir", confirm: true, limite: 1 }),
      deps,
    );
    expect(r.ok).toBe(true);
    expect(JSON.stringify(r)).not.toContain("proximoCursor");
    expect(JSON.stringify(r)).not.toContain("p1-jovem");
  });

  it("sem modo, o runner roda dry-run mesmo com confirm", async () => {
    const { deps, registrarCalls } = depsFake();
    const r = await rodarRetrospectivaRascunhos(ctx({ confirm: true }), deps);
    expect(r.ok).toBe(true);
    expect(r.modo).toBe("dry-run");
    expect(registrarCalls).toHaveLength(0);
  });
});
