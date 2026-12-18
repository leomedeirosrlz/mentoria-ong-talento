// Semântica de publicação da retrospectiva agregada (decisão do
// usuário, 2026-12-15): sem primeira publicação revisada, nada da
// edição agregada é visível; depois do destravamento, a leitura é
// recalculada ao vivo dos dados atuais (encontro/capítulo novo entra
// sem republicar). Cobre também o lote F16 (dry-run padrão não escreve;
// persistir é idempotente pela hash) e o snapshot multi-jornada.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import type { RetroCarga } from "./retrospectiva-carga";
import { montarSequenciaDaEdicao } from "./retrospectiva-edicao-cenas";
import type { Trilha } from "./types";

const m = vi.hoisted(() => ({
  carregarRetroJovem: vi.fn(),
  carregarRetroMentor: vi.fn(),
  lerPublicadaDoLeitor: vi.fn(),
  getMe: vi.fn(),
  demoAtivo: vi.fn(),
}));

vi.mock("./retrospectiva-carga", () => ({
  carregarRetroJovem: m.carregarRetroJovem,
  carregarRetroMentor: m.carregarRetroMentor,
}));
vi.mock("./retrospectiva-geracoes", () => ({
  lerPublicadaDoLeitor: m.lerPublicadaDoLeitor,
}));
vi.mock("./queries", () => ({ getMe: m.getMe }));
vi.mock("./demo/mode", () => ({ demoAtivo: m.demoAtivo }));

import {
  tentarSequenciaEdicaoAgregadaJovem,
  tentarSequenciaEdicaoAgregadaMentor,
} from "./retrospectiva-edicao-agregada";
import {
  comCacheLeituraRetrospectivaViva,
  limparCacheLeituraRetrospectivaViva,
} from "./retrospectiva-leitura-cache";
import { montarEntradaDaCarga } from "./retrospectiva-edicao-cenas";
import {
  executarLoteRetrospectiva,
  montarParesDoUniverso,
} from "./retrospectiva-lote";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";

function dadosCapitulo({
  realizados = 3,
  trilha = "dpp" as Trilha,
  mentoradoNome = "Ana Silva",
}: {
  realizados?: number;
  trilha?: Trilha;
  mentoradoNome?: string;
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
      assuntos: [{ id: "estudos", tema: "Estudos", encontros: 2, numeros: [1] }],
      persona: null,
    },
    fase:
      realizados >= 16
        ? "completa"
        : realizados >= 2
          ? "parcial"
          : realizados === 1
            ? "inicial"
            : "zerada",
    desbloqueada: realizados > 0,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome,
      trilha,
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
    encontros,
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

function cargaDe(
  capitulos: { duplaId: string; dados?: Parameters<typeof dadosCapitulo>[0] }[],
  papel: "jovem" | "mentor" = "jovem",
): RetroCarga {
  const edicao = comporEdicaoRetrospectiva(
    capitulos.map((capitulo) => ({
      origem: {
        duplaId: capitulo.duplaId,
        trilha: "dpp" as Trilha,
        status: "ativa" as const,
        iniciadaEm: "2026-02-01",
        encerradaEm: null,
      },
      dados: dadosCapitulo(capitulo.dados),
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
        dados: dadosCapitulo(fonte?.dados),
        momentos: bloco.momentos,
        minutosEmDupla: null,
      };
    }),
  } as RetroCarga;
}

const MONTAGEM_ANTIGA = {
  sequencia: [
    { tipo: "abertura", texto: "VERSAO ANTIGA PUBLICADA" },
    { tipo: "cartao_final" },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  limparCacheLeituraRetrospectivaViva();
  m.getMe.mockResolvedValue({ id: "leitor-1" });
  m.demoAtivo.mockResolvedValue(false);
});

describe("(a) jovem sem publicada não vê a agregada", () => {
  it("devolve null mesmo com carga viva disponível — e nem carrega a carga", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(null);
    m.carregarRetroJovem.mockResolvedValue(cargaDe([{ duplaId: "d1" }]));
    await expect(tentarSequenciaEdicaoAgregadaJovem()).resolves.toBeNull();
    expect(m.lerPublicadaDoLeitor).toHaveBeenCalledWith("jovem");
    expect(m.carregarRetroJovem).not.toHaveBeenCalled();
  });
});

describe("(b) jovem com publicada vê a composição viva, sem republicar", () => {
  it("serve cenas recalculadas da carga atual, não o snapshot publicado", async () => {
    const cargaAtual = cargaDe([
      { duplaId: "d1", dados: { realizados: 3 } },
      { duplaId: "d2", dados: { realizados: 4 } },
    ]);
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaAtual);

    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(cenas).toEqual(montarSequenciaDaEdicao(cargaAtual).cenas);
    expect(JSON.stringify(cenas)).not.toContain("VERSAO ANTIGA PUBLICADA");
  });

  it("mantém a omissão na dupla revisada mesmo se a posição mudar", async () => {
    const antiga = montarSequenciaDaEdicao(cargaDe([{ duplaId: "d2" }]));
    const sequencia = antiga.cenas.map(c => c.tipo === "conector" && c.juncao === "abertura"
      ? { ...c, bibliotecaId: "biblioteca:neutro:fallback:1" }
      : c);
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { sequencia, copyPorCapitulo: antiga.copyPorCapitulo },
      versao: 1,
    });
    const carga = cargaDe([{ duplaId: "d1" }, { duplaId: "d2" }]);
    m.carregarRetroJovem.mockResolvedValue(carga);
    const cenas = await tentarSequenciaEdicaoAgregadaJovem();
    expect(cenas?.filter(c => c.tipo === "conector" && c.juncao === "abertura")
      .map(c => carga.edicao.jornadas[c.indiceCapitulo!].duplaId)).toEqual(["d1"]);
  });

  it("capítulo novo entra na leitura sem nova publicação", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(
      cargaDe([{ duplaId: "d1", dados: { realizados: 3 } }]),
    );
    const antes = await tentarSequenciaEdicaoAgregadaJovem();

    // passada a janela curta do cache das páginas, a leitura é recalculada
    limparCacheLeituraRetrospectivaViva();
    m.carregarRetroJovem.mockResolvedValue(
      cargaDe([
        { duplaId: "d1", dados: { realizados: 3 } },
        { duplaId: "d2", dados: { realizados: 5 } },
      ]),
    );
    const depois = await tentarSequenciaEdicaoAgregadaJovem();
    expect(depois).not.toEqual(antes);
    expect(depois!.length).toBeGreaterThan(antes!.length);
  });

  it("do 13º ao 16º encontro a leitura publicada viva reflete os novos encontros sem republicar", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    const carga13 = cargaDe([
      { duplaId: "d1", dados: { realizados: 13 } },
    ]);
    m.carregarRetroJovem.mockResolvedValue(carga13);
    const antes = await tentarSequenciaEdicaoAgregadaJovem();
    expect(antes).toEqual(montarSequenciaDaEdicao(carga13).cenas);

    limparCacheLeituraRetrospectivaViva();
    const carga16 = cargaDe([
      { duplaId: "d1", dados: { realizados: 16 } },
    ]);
    m.carregarRetroJovem.mockResolvedValue(carga16);
    const depois = await tentarSequenciaEdicaoAgregadaJovem();
    expect(depois).not.toEqual(antes);
    expect(depois).toEqual(montarSequenciaDaEdicao(carga16).cenas);
  });
});

describe("(c) mentor: mesma semântica, sem nome de jovem", () => {
  it("sem publicada devolve null", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(null);
    m.carregarRetroMentor.mockResolvedValue(
      cargaDe([{ duplaId: "d1" }], "mentor"),
    );
    await expect(tentarSequenciaEdicaoAgregadaMentor()).resolves.toBeNull();
    expect(m.lerPublicadaDoLeitor).toHaveBeenCalledWith("mentor");
    expect(m.carregarRetroMentor).not.toHaveBeenCalled();
  });

  it("com publicada serve a viva e nenhuma cena nomeia a jovem", async () => {
    const cargaMentor = cargaDe(
      [
        { duplaId: "d1", dados: { mentoradoNome: "Ana Silva" } },
        { duplaId: "d2", dados: { mentoradoNome: "Bruno Reis" } },
      ],
      "mentor",
    );
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 2,
    });
    m.carregarRetroMentor.mockResolvedValue(cargaMentor);

    const cenas = await tentarSequenciaEdicaoAgregadaMentor();
    expect(cenas).toEqual(montarSequenciaDaEdicao(cargaMentor).cenas);
    const texto = JSON.stringify(cenas);
    expect(texto).not.toContain("Ana Silva");
    expect(texto).not.toContain("Bruno Reis");
  });
});

describe("(c2) cache curto da leitura viva das páginas", () => {
  it("mesma visita repetida usa o atalho sem reler publicada nem carga", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(
      cargaDe([{ duplaId: "d1", dados: { realizados: 3 } }]),
    );

    const a = await tentarSequenciaEdicaoAgregadaJovem();
    const b = await tentarSequenciaEdicaoAgregadaJovem();
    expect(b).toEqual(a);
    expect(m.lerPublicadaDoLeitor).toHaveBeenCalledTimes(1);
    expect(m.carregarRetroJovem).toHaveBeenCalledTimes(1);
  });

  it("isola leitor e papel pela chave: jovem/mentor e outro leitor não compartilham", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaDe([{ duplaId: "d1" }], "jovem"));
    m.carregarRetroMentor.mockResolvedValue(cargaDe([{ duplaId: "d1" }], "mentor"));

    await tentarSequenciaEdicaoAgregadaJovem();
    await tentarSequenciaEdicaoAgregadaJovem();
    await tentarSequenciaEdicaoAgregadaMentor();
    await tentarSequenciaEdicaoAgregadaMentor();
    expect(m.carregarRetroJovem).toHaveBeenCalledTimes(1);
    expect(m.carregarRetroMentor).toHaveBeenCalledTimes(1);

    m.getMe.mockResolvedValue({ id: "leitor-2" });
    await tentarSequenciaEdicaoAgregadaJovem();
    expect(m.carregarRetroJovem).toHaveBeenCalledTimes(2);
  });

  it("ausência de publicada não fica em cache — duas visitas voltam a consultar", async () => {
    m.lerPublicadaDoLeitor.mockResolvedValue(null);
    await expect(tentarSequenciaEdicaoAgregadaJovem()).resolves.toBeNull();
    await expect(tentarSequenciaEdicaoAgregadaJovem()).resolves.toBeNull();
    expect(m.lerPublicadaDoLeitor).toHaveBeenCalledTimes(2);
    expect(m.carregarRetroJovem).not.toHaveBeenCalled();
  });

  it("modo demo não usa o cache de leitor autenticado", async () => {
    m.demoAtivo.mockResolvedValue(true);
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: MONTAGEM_ANTIGA,
      versao: 1,
    });
    m.carregarRetroJovem.mockResolvedValue(cargaDe([{ duplaId: "d1" }]));

    await tentarSequenciaEdicaoAgregadaJovem();
    await tentarSequenciaEdicaoAgregadaJovem();
    expect(m.carregarRetroJovem).toHaveBeenCalledTimes(2);
  });
});

describe("(d) lote: dry-run não persiste; persistir é idempotente", () => {
  const pares = [
    {
      pessoaId: "p-jovem",
      papel: "jovem" as const,
      carga: cargaDe([{ duplaId: "d1", dados: { realizados: 4 } }]),
    },
    {
      pessoaId: "p-mentor",
      papel: "mentor" as const,
      carga: cargaDe([{ duplaId: "d9", dados: { realizados: 6 } }], "mentor"),
    },
  ];

  function registrarFake() {
    const porHash = new Map<string, string>();
    let seq = 0;
    const registrar = vi.fn(
      async (entrada: { fontesHash: string }) => {
        const existente = porHash.get(entrada.fontesHash);
        if (existente) return { id: null };
        const id = `ger-${++seq}`;
        porHash.set(entrada.fontesHash, id);
        return { id };
      },
    );
    return { registrar, porHash };
  }

  it("dry-run (padrão) monta rascunhos sem chamar o registrar", async () => {
    const { registrar } = registrarFake();
    const r = await executarLoteRetrospectiva(pares, {
      registrar: registrar as unknown as RegistrarGeracao,
      geradoEm: "2026-12-15T12:00:00.000Z",
    });
    expect(r.modo).toBe("dry-run");
    expect(r.persistencia).toBeNull();
    expect(registrar).not.toHaveBeenCalled();
    expect(r.dryRun.every((d) => d.ok)).toBe(true);
  });

  it("persistindo duas vezes com as mesmas fontes, a 2ª é no-op por hash", async () => {
    const { registrar } = registrarFake();
    const lote = {
      registrar: registrar as unknown as RegistrarGeracao,
    };
    const r1 = await executarLoteRetrospectiva(pares, {
      ...lote,
      persistir: true,
      geradoEm: "2026-12-15T12:00:00.000Z",
    });
    expect(r1.modo).toBe("persistido");
    expect(r1.persistencia!.every((p) => p.ok && p.versaoCriada)).toBe(true);

    const r2 = await executarLoteRetrospectiva(pares, {
      ...lote,
      persistir: true,
      geradoEm: "2026-12-15T12:00:00.000Z",
    });
    expect(r2.persistencia!.every((p) => p.ok && !p.versaoCriada)).toBe(true);
  });

  it("lote lê dados frescos e ignora o cache das páginas", async () => {
    // pré-popula o atalho das páginas com uma sentinela que não pode vazar
    await comCacheLeituraRetrospectivaViva("leitor-1", "mentor", async () => [
      { tipo: "abertura", texto: "SENTINELA_CACHE_PAGINA" },
    ] as never);
    const { registrar } = registrarFake();
    const r = await executarLoteRetrospectiva(pares, {
      registrar: registrar as unknown as RegistrarGeracao,
      persistir: true,
      geradoEm: "2026-12-15T12:00:00.000Z",
    });
    expect(r.modo).toBe("persistido");
    expect(r.persistencia).toHaveLength(pares.length);
    expect(JSON.stringify(registrar.mock.calls)).not.toContain("SENTINELA_CACHE_PAGINA");
  });

  it("universo: loader que lança vira carga isolada, não derruba o lote", async () => {
    const montados = await montarParesDoUniverso(
      [
        { pessoaId: "ok", papel: "jovem" },
        { pessoaId: "boom", papel: "jovem" },
      ],
      async (pessoa) => {
        if (pessoa.pessoaId === "boom") throw new Error("sem acesso");
        return cargaDe([{ duplaId: "d1" }]);
      },
    );
    expect(montados).toHaveLength(2);
    expect(montados[1].carga).toBeNull();
    const r = await executarLoteRetrospectiva(montados, {});
    expect(r.dryRun[0].ok).toBe(true);
    expect(r.dryRun[1]).toMatchObject({ ok: false });
  });
});

describe("snapshot multi-jornada (multi_jornada_pendente escopado)", () => {
  it("entrada por capítulo mantém fatos elegíveis e hash sensível a encontro novo", () => {
    const base = cargaDe([
      { duplaId: "d1", dados: { realizados: 3 } },
      { duplaId: "d2", dados: { realizados: 3 } },
    ]);
    const entrada = montarEntradaDaCarga(base, "2026-12-15T12:00:00.000Z");
    expect(entrada.exclusao).toBeUndefined();
    expect(
      Object.values(entrada.fatos).some((f) => f.elegivel),
    ).toBe(true);

    const comEncontroNovo = cargaDe([
      { duplaId: "d1", dados: { realizados: 3 } },
      { duplaId: "d2", dados: { realizados: 6 } },
    ]);
    const entradaNova = montarEntradaDaCarga(
      comEncontroNovo,
      "2026-12-15T12:00:00.000Z",
    );
    expect(entradaNova.fontes_hash).not.toBe(entrada.fontes_hash);
  });
});
