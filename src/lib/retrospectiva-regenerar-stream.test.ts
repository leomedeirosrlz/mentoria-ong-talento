import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import type { Trilha } from "./types";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";
import type { DependenciasChunkRetrospectiva } from "./jobs-retrospectiva";
import type { PessoaElegivelLote } from "./retrospectiva-lote";
import {
  formatarEventoSSE,
  PING_SSE,
  regenerarTodasPorPessoa,
  type EventoRegeneracao,
} from "./retrospectiva-regenerar-stream";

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

const GERADO_EM = "2026-06-01T12:00:00.000Z";
const codificarFake = (c: string) => `tok:${c}`;

function montarDeps(ordem: string[]) {
  const registrar: RegistrarGeracao = async (entrada) => {
    ordem.push(`registrar:${entrada.leitor}`);
    return { id: `ger-${entrada.leitor}` };
  };
  const carregarCargaPessoa = vi.fn(
    async (pessoa: PessoaElegivelLote): Promise<RetroCarga | null> => {
      ordem.push(`carga:${pessoa.pessoaId}`);
      if (pessoa.pessoaId === "p2-mentor") {
        throw new Error("sessao_efemera: mint falhou");
      }
      if (pessoa.pessoaId === "p3-jovem") return null;
      return cargaDe(pessoa.papel === "mentor" ? "mentor" : "jovem");
    },
  );
  const deps: DependenciasChunkRetrospectiva & {
    registrar: RegistrarGeracao;
  } = {
    montarUniverso: async () => UNIVERSO,
    carregarCargaPessoa,
    registrar,
  };
  return { deps, carregarCargaPessoa };
}

describe("regenerarTodasPorPessoa", () => {
  it("salva por partes: registra a pessoa 1 antes de carregar a 2", async () => {
    const ordem: string[] = [];
    const { deps } = montarDeps(ordem);
    const eventos: EventoRegeneracao[] = [];
    const r = await regenerarTodasPorPessoa(
      { geradoEm: GERADO_EM, codificarCursor: codificarFake },
      deps,
      (ev) => {
        eventos.push(ev);
      },
    );

    expect(r.estado).toBe("concluido");
    expect(r.proximoCursor).toBeNull();
    const idxRegistroP1 = ordem.indexOf("registrar:p1-jovem");
    const idxCargaP2 = ordem.indexOf("carga:p2-mentor");
    expect(idxRegistroP1).toBeGreaterThan(-1);
    expect(idxRegistroP1).toBeLessThan(idxCargaP2);

    // primeiro evento já traz o total; cursor avança por pessoa
    expect(eventos[0]).toMatchObject({
      tipo: "progresso",
      contadores: { elegiveis: 3, processados: 0 },
    });
    const aposP1 = eventos.find(
      (e) => e.tipo === "progresso" && e.contadores.processados === 1,
    )!;
    expect(aposP1.cursorToken).toBe("tok:p1-jovem");
    expect(eventos.at(-1)).toMatchObject({ tipo: "concluido", cursorToken: null });

    expect(r.contadores).toMatchObject({
      elegiveis: 3,
      processados: 3,
      comCarga: 1,
      semCarga: 1,
      falhasMint: 1,
      falhasCarga: 0,
      falhasEscrita: 0,
      versaoCriada: 1,
      rascunhosOk: 1,
    });
  });

  it("abort entre pessoas não carrega a próxima e fecha parado com cursor", async () => {
    const ordem: string[] = [];
    const { deps, carregarCargaPessoa } = montarDeps(ordem);
    const ctl = new AbortController();
    const eventos: EventoRegeneracao[] = [];
    const r = await regenerarTodasPorPessoa(
      {
        geradoEm: GERADO_EM,
        codificarCursor: codificarFake,
        signal: ctl.signal,
      },
      deps,
      (ev) => {
        eventos.push(ev);
        if (ev.tipo === "progresso" && ev.contadores.processados === 1) {
          ctl.abort();
        }
      },
    );

    expect(r.estado).toBe("parado");
    expect(r.proximoCursor).toBe("p1-jovem");
    expect(carregarCargaPessoa).toHaveBeenCalledTimes(1);
    expect(ordem).toEqual(["carga:p1-jovem", "registrar:p1-jovem"]);
    expect(eventos.at(-1)).toMatchObject({
      tipo: "parado",
      cursorToken: "tok:p1-jovem",
      contadores: { elegiveis: 3, processados: 1, versaoCriada: 1 },
    });
  });

  it("retoma do cursor sem repetir quem já foi", async () => {
    const { deps, carregarCargaPessoa } = montarDeps([]);
    const eventos: EventoRegeneracao[] = [];
    const r = await regenerarTodasPorPessoa(
      { cursor: "p1-jovem", geradoEm: GERADO_EM, codificarCursor: codificarFake },
      deps,
      (ev) => {
        eventos.push(ev);
      },
    );
    expect(r.estado).toBe("concluido");
    expect(carregarCargaPessoa).toHaveBeenCalledTimes(2);
    expect(carregarCargaPessoa.mock.calls[0][0].pessoaId).toBe("p2-mentor");
    expect(r.contadores).toMatchObject({ processados: 2, elegiveis: 3 });
    expect(eventos[0]).toMatchObject({ cursorToken: "tok:p1-jovem" });
  });

  it("falha de escrita de uma pessoa é isolada e contada", async () => {
    const ordem: string[] = [];
    const { deps } = montarDeps(ordem);
    const depsFalhaEscrita = {
      ...deps,
      registrar: (async (entrada: Parameters<RegistrarGeracao>[0]) => {
        ordem.push(`registrar:${entrada.leitor}`);
        return { erro: "falha de escrita simulada" };
      }) satisfies RegistrarGeracao,
    };
    const r = await regenerarTodasPorPessoa(
      { geradoEm: GERADO_EM, codificarCursor: codificarFake },
      depsFalhaEscrita,
      () => {},
    );
    expect(r.estado).toBe("concluido");
    expect(r.contadores).toMatchObject({
      processados: 3,
      falhasEscrita: 1,
      versaoCriada: 0,
    });
    // as seguintes foram tentadas mesmo após a falha de escrita
    expect(ordem).toContain("carga:p2-mentor");
    expect(ordem).toContain("carga:p3-jovem");
  });

  it("serialização SSE: data JSON terminado em linha dupla; ping é comentário", () => {
    const ev: EventoRegeneracao = {
      tipo: "progresso",
      contadores: {
        elegiveis: 3,
        processados: 1,
        comCarga: 1,
        semCarga: 0,
        falhasMint: 0,
        falhasCarga: 0,
        rascunhosOk: 1,
        versaoCriada: 1,
        semAlteracao: 0,
        falhasEscrita: 0,
      },
      cursorToken: "tok:p1-jovem",
    };
    const texto = formatarEventoSSE(ev);
    expect(texto.startsWith("data: ")).toBe(true);
    expect(texto.endsWith("\n\n")).toBe(true);
    expect(JSON.parse(texto.slice(6).trim())).toEqual(ev);
    expect(PING_SSE).toBe(": ping\n\n");
  });
});
