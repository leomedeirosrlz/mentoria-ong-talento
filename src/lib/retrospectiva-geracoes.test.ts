import { describe, expect, it } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import {
  diffMontagens,
  fatosSnapshotDaCarga,
  montagemDoRascunho,
  omitirConectorNaMontagem,
  persistirRascunhosComRegistrar,
  type RegistrarGeracao,
} from "./retrospectiva-geracoes";
import { montarRascunhoDryRun } from "./retrospectiva-dry-run";
import type { Trilha } from "./types";

function dadosCapitulo({
  realizados = 3,
  inicio = "2026-02-12",
  fim = null as string | null,
  trilha = "dpp" as Trilha,
  mentoradoNome = "Ana Silva",
  assuntos = [{ id: "estudos", tema: "Estudos", encontros: 2 }],
}: {
  realizados?: number;
  inicio?: string | null;
  fim?: string | null;
  trilha?: Trilha;
  mentoradoNome?: string;
  assuntos?: { id: string; tema: string; encontros: number }[];
} = {}): DadosRetrospectiva {
  const encontros = Array.from({ length: realizados }, (_, indice) => ({
    numero: indice + 1,
    data: `2026-0${Math.min(indice + 2, 9)}-1${Math.min(indice, 8)}`,
    tema: "Estudos",
    avaliacao: null,
    trechos: [],
  }));
  return {
    inicioTurma: null,
    conversas: {
      assuntos: assuntos.map((a) => ({ ...a, numeros: [1] })),
      persona: null,
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome,
      trilha,
      status: "ativa",
      inicio,
      fim,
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
    encontros,
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

function cargaDe(
  capitulos: {
    duplaId: string;
    trilha?: Trilha;
    minutosEmDupla?: number | null;
    dados?: Parameters<typeof dadosCapitulo>[0];
  }[],
  papel: "jovem" | "mentor" = "jovem",
): RetroCarga {
  const edicao = comporEdicaoRetrospectiva(
    capitulos.map((capitulo) => ({
      origem: {
        duplaId: capitulo.duplaId,
        trilha: capitulo.trilha ?? "dpp",
        status: "ativa" as const,
        iniciadaEm: "2026-02-01",
        encerradaEm: null,
      },
      dados: dadosCapitulo({
        trilha: capitulo.trilha ?? "dpp",
        ...capitulo.dados,
      }),
      papel,
    })),
    { leitorId: "leitor-1", papel },
  );
  return {
    leitorId: "leitor-1",
    papel,
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((bloco) => {
      const fonte = capitulos.find((c) => c.duplaId === bloco.duplaId);
      return {
        origem: bloco.origem,
        duplaId: bloco.duplaId,
        trilha: bloco.trilha,
        fase: bloco.fase,
        dados: dadosCapitulo({
          trilha: bloco.trilha,
          ...fonte?.dados,
        }),
        momentos: bloco.momentos,
        minutosEmDupla: fonte?.minutosEmDupla ?? null,
      };
    }),
  } as RetroCarga;
}

const GERADO_EM = "2026-06-01T12:00:00.000Z";

describe("persistirRascunhosComRegistrar", () => {
  it("registra rascunho completo: montagem com origem por junção e snapshot factual", async () => {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 300, dados: { realizados: 5 } },
    ]);
    const chamadas: Parameters<RegistrarGeracao>[0][] = [];
    const registrar: RegistrarGeracao = async (entrada) => {
      chamadas.push(entrada);
      return { id: "uuid-1" };
    };
    const resultados = await persistirRascunhosComRegistrar(
      [{ pessoaId: "p1", papel: "jovem", carga }],
      registrar,
      { geradoEm: GERADO_EM },
    );
    expect(resultados).toHaveLength(1);
    expect(resultados[0]).toMatchObject({
      ok: true,
      pessoaId: "p1",
      versaoCriada: true,
    });
    expect(chamadas).toHaveLength(1);
    const chamada = chamadas[0];
    expect(chamada.edicaoKey).toMatch(/^[0-9a-f]{24}$/);
    expect(chamada.fontesHash).toMatch(/^[0-9a-f]{24}$/);
    // montagem carrega a sequência renderizável e a origem por junção
    const montagem = chamada.montagem as unknown as ReturnType<
      typeof montagemDoRascunho
    >;
    expect(montagem.sequencia.length).toBeGreaterThan(1);
    expect(
      montagem.conectores.every((c) => c.origem.startsWith("biblioteca:")),
    ).toBe(true);
    expect(montagem.checklist.length).toBe(7);
    // snapshot factual: os fatos da montagem congelados junto
    const fatos = chamada.fatos as { fatos: Record<string, unknown> };
    expect(fatos.fatos).toBeTypeOf("object");
    expect(Object.keys(fatos.fatos).length).toBeGreaterThan(0);
  });

  it("no-op da RPC (mesma hash) vira versaoCriada false, não erro", async () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const registrar: RegistrarGeracao = async () => ({ id: null });
    const [resultado] = await persistirRascunhosComRegistrar(
      [{ pessoaId: "p1", papel: "jovem", carga }],
      registrar,
      { geradoEm: GERADO_EM },
    );
    expect(resultado).toMatchObject({ ok: true, versaoCriada: false });
  });

  it("erro de um par não derruba o lote — mesmo contrato do dry-run", async () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const registrar: RegistrarGeracao = async (entrada) =>
      entrada.leitor === "p1"
        ? { erro: "Papel de leitura inválido." }
        : { id: "uuid-2" };
    const resultados = await persistirRascunhosComRegistrar(
      [
        { pessoaId: "p1", papel: "jovem", carga },
        { pessoaId: "p2", papel: "mentor", carga: cargaDe([{ duplaId: "d2" }], "mentor") },
      ],
      registrar,
      { geradoEm: GERADO_EM },
    );
    expect(resultados).toHaveLength(2);
    expect(resultados[0]).toMatchObject({ ok: false, erro: "Papel de leitura inválido." });
    expect(resultados[1]).toMatchObject({ ok: true, versaoCriada: true });
  });

  it("par sem carga vira erro isolado auditável sem chamar a RPC", async () => {
    let chamadas = 0;
    const registrar: RegistrarGeracao = async () => {
      chamadas += 1;
      return { id: "x" };
    };
    const [resultado] = await persistirRascunhosComRegistrar(
      [{ pessoaId: "p1", papel: "jovem", carga: null }],
      registrar,
      { geradoEm: GERADO_EM },
    );
    expect(resultado).toMatchObject({ ok: false, pessoaId: "p1" });
    expect((resultado as { erro?: string }).erro).toContain("sem carga");
    expect(chamadas).toBe(0);
  });

  it("lote inteiro usa o mesmo carimbo — determinismo dentro da rodada", async () => {
    const hashes: string[] = [];
    const registrar: RegistrarGeracao = async (entrada) => {
      hashes.push(entrada.fontesHash);
      return { id: "x" };
    };
    const carga = cargaDe([{ duplaId: "d1" }]);
    await persistirRascunhosComRegistrar(
      [
        { pessoaId: "p1", papel: "jovem", carga },
        { pessoaId: "p1", papel: "jovem", carga },
      ],
      registrar,
      { geradoEm: GERADO_EM },
    );
    expect(hashes[0]).toBe(hashes[1]);
  });
});

describe("omitirConectorNaMontagem", () => {
  function montagemBase() {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 300, dados: { realizados: 5 } },
    ]);
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );
    return montagemDoRascunho(rascunho);
  }

  it("troca o texto do conector pelo neutro sem deixar buraco e marca fallback na origem", () => {
    const montagem = montagemBase();
    const alvo = montagem.sequencia.find((cena) => cena.tipo === "conector");
    if (!alvo || alvo.tipo !== "conector") throw new Error("sem conector");
    const antes = alvo.texto;

    const nova = omitirConectorNaMontagem(montagem, alvo.chave);
    expect(nova).not.toBeNull();
    const depois = nova!.sequencia.find(
      (cena) => cena.tipo === "conector" && cena.chave === alvo.chave,
    );
    if (!depois || depois.tipo !== "conector") throw new Error("sumiu");
    expect(depois.texto).toBe("Esse pedaço não podia ficar de fora.");
    expect(depois.texto).not.toBe(antes);
    expect(depois.bibliotecaId).toBe("biblioteca:neutro:fallback:1");
    // a trilha de conectores registra a origem neutra com fallback
    const conector = nova!.conectores.find(
      (c) => `${c.indiceCapitulo}:${c.juncao}` === `${alvo.indiceCapitulo}:${alvo.juncao}`,
    );
    expect(conector?.fallback).toBe(true);
    expect(conector?.origem).toBe("biblioteca:neutro:fallback:1");
    // as outras cenas não mudaram
    expect(nova!.sequencia.length).toBe(montagem.sequencia.length);
  });

  it("chave inexistente devolve null — a action converte em erro amigável", () => {
    expect(omitirConectorNaMontagem(montagemBase(), "conector:9:corpo")).toBeNull();
  });
});

describe("fatosSnapshotDaCarga", () => {
  it("congela os fatos da edição com a edicao_key junto", () => {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 300, dados: { realizados: 5 } },
    ]);
    const snapshot = fatosSnapshotDaCarga(carga, GERADO_EM) as {
      fatos: Record<string, unknown>;
      edicao_key: string;
    };
    expect(snapshot.edicao_key).toMatch(/^[0-9a-f]{24}$/);
    expect(snapshot.fatos["tempo:total"]).toBeDefined();
  });

  it("é serializável como jsonb — sem undefined nem função", () => {
    const carga = cargaDe([{ duplaId: "d1" }]);
    const snapshot = fatosSnapshotDaCarga(carga, GERADO_EM);
    expect(() => JSON.parse(JSON.stringify(snapshot))).not.toThrow();
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});

describe("diffMontagens", () => {
  function montagemDe(r: number) {
    const carga = cargaDe([
      { duplaId: "d1", minutosEmDupla: 300, dados: { realizados: r } },
    ]);
    const rascunho = montarRascunhoDryRun(
      { pessoaId: "p1", papel: "jovem", carga },
      { geradoEm: GERADO_EM },
    );
    return montagemDoRascunho(rascunho);
  }

  it("mesma montagem zera o diff — fatos iguais não acusam mudança", () => {
    const a = montagemDe(5);
    expect(diffMontagens(a, a)).toMatchObject({ mudadas: 0, novas: 0, sumidas: 0 });
  });

  it("fato novo relevante aparece como cena alterada — o diff da fila avisa", () => {
    const antes = montagemDe(4);
    const depois = montagemDe(5);
    const diff = diffMontagens(depois, antes);
    expect(diff.mudadas + diff.novas + diff.sumidas).toBeGreaterThan(0);
  });

  it("cena omitida conta como removida", () => {
    const antes = montagemDe(5);
    const depois = {
      ...antes,
      sequencia: antes.sequencia.slice(1),
    };
    expect(diffMontagens(depois, antes).sumidas).toBe(1);
  });
});
