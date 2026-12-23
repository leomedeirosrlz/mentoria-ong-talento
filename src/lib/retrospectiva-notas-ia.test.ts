// Resumo das notas internas do mentor (spec 034, US6): higiene do prompt,
// validador da resposta, lote atrás da flag e reaplicação só da publicada.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dadosComPersona } from "./retrospectiva-apelido-ia.fixture";
import type { RetroCarga } from "./retrospectiva-carga";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import { montarSequenciaDaEdicao } from "./retrospectiva-edicao-cenas";
import { agruparCenasEmTelas, perguntaDaTela } from "./retrospectiva-agregada-telas";
import type { Trilha } from "./types";

const m = vi.hoisted(() => ({
  chamarModelo: vi.fn(),
  providerConfigurado: vi.fn(),
  carregarRetroJovem: vi.fn(),
  carregarRetroMentor: vi.fn(),
  lerPublicadaDoLeitor: vi.fn(),
}));
vi.mock("./ia/provider", () => ({
  chamarModelo: m.chamarModelo,
  providerConfigurado: m.providerConfigurado,
}));
vi.mock("./retrospectiva-carga", () => ({
  carregarRetroJovem: m.carregarRetroJovem,
  carregarRetroMentor: m.carregarRetroMentor,
}));
vi.mock("./retrospectiva-geracoes", () => ({
  lerPublicadaDoLeitor: m.lerPublicadaDoLeitor,
}));

import {
  TIMEOUT_NOTAS_MS,
  cargaComRegistrosResumidos,
  encontrosDoPrompt,
  higienizarNota,
  montarPromptNotas,
  resumosDaMontagemPublicada,
  resumosValidos,
  type NotasDaDupla,
} from "./retrospectiva-notas-ia";
import { executarLoteRetrospectiva } from "./retrospectiva-lote";
import type { IaConfig } from "./ia/config";
import { tentarSequenciaEdicaoAgregadaMentor } from "./retrospectiva-edicao-agregada";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";

const resposta = (content: string) => ({
  ok: true as const,
  mensagem: { role: "assistant" as const, content },
});

function cargaMentor(duplaId = "d1"): RetroCarga {
  const dados = { ...dadosComPersona(), resumo: { ...dadosComPersona().resumo, mentoradoNome: "a jovem" } };
  const edicao = comporEdicaoRetrospectiva(
    [
      {
        origem: {
          duplaId,
          trilha: "dpp" as Trilha,
          status: "ativa" as const,
          iniciadaEm: "2026-02-01",
          encerradaEm: null,
        },
        dados,
        papel: "mentor",
      },
    ],
    { leitorId: "mentor-1", papel: "mentor" },
  );
  return {
    leitorId: "mentor-1",
    papel: "mentor",
    fase: edicao.fase,
    multiJornada: edicao.multiJornada,
    momentos: [],
    edicao,
    jornadas: edicao.jornadas.map((bloco) => ({
      origem: bloco.origem,
      duplaId: bloco.duplaId,
      trilha: bloco.trilha,
      fase: bloco.fase,
      dados,
      momentos: bloco.momentos,
      minutosEmDupla: null,
    })),
  } as unknown as RetroCarga;
}

function notas(duplaId = "d1"): NotasDaDupla {
  return {
    duplaId,
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    encontros: [
      {
        numero: 1,
        tema: "Currículo",
        reflexoes: "A Ana chegou travada, mas topou reescrever o resumo do currículo comigo.",
        observacoes: "Contato dela: ana.souza@exemplo.com e (11) 98888-7777.",
        proximoPassoDetalhe: null,
      },
      {
        numero: 2,
        tema: "Entrevista",
        reflexoes: null,
        observacoes: null,
        proximoPassoDetalhe: null,
      },
      {
        numero: 3,
        tema: "Entrevista",
        reflexoes: "Ensaiamos a entrevista em voz alta e ela respondeu com calma.",
        observacoes: null,
        proximoPassoDetalhe: "Simular a dinâmica de grupo",
      },
    ],
  };
}

const JSON_BOM = JSON.stringify({
  encontros: [
    { numero: 3, titulo: "Ensaio em voz alta", resumo: "Vocês ensaiaram a entrevista e a pessoa mentorada respondeu com mais calma." },
    { numero: 1, titulo: "Currículo reescrito", resumo: "Você ajudou a destravar o resumo do currículo, reescrito em conjunto." },
  ],
});

beforeEach(() => {
  vi.resetAllMocks();
  m.providerConfigurado.mockReturnValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("o que vai ao modelo", () => {
  it("troca nomes e contatos por marcadores e apara a nota", () => {
    const limpa = higienizarNota(
      "A Ana Luiza mandou ana@x.com, ligou de 11 98888-7777 e viu https://x.y/z",
      ["ana", "luiza"],
    );
    expect(limpa).toBe("A [pessoa] [pessoa] mandou [contato], ligou de [contato] e viu [contato]");
    expect(higienizarNota("x".repeat(900), [])!.length).toBeLessThanOrEqual(601);
    expect(higienizarNota("   ", [])).toBeNull();
  });

  it("só encontros com nota escrita entram, sem nome nem contato", () => {
    const encontros = encontrosDoPrompt(notas());
    expect(encontros.map((e) => e.numero)).toEqual([1, 3]);
    const prompt = JSON.stringify(montarPromptNotas(encontros, false));
    expect(prompt).not.toMatch(/Ana|Luiza|Souza|Marta|@exemplo|98888/);
    expect(prompt).toContain("Simular a dinâmica de grupo");
    expect(prompt).not.toMatch(/dificuldade"|apoio"|avaliacao"/);
  });
});

describe("validador da resposta", () => {
  const numeros = [1, 3];

  it("aceita JSON (até em bloco de código) e ordena por encontro", () => {
    const r = resumosValidos("```json\n" + JSON_BOM + "\n```", notas(), numeros);
    expect(r).toMatchObject({ tipo: "registros", origem: "resumo-notas", sessao: false });
    expect(r!.encontros.map((e) => e.numero)).toEqual([1, 3]);
    expect(r!.encontros[0].trechos[0].rotulo).toBe("Currículo reescrito");
  });

  it("descarta item com nome, assunto sensível, número fora do prompt ou travessão", () => {
    const itens = [
      { numero: 1, titulo: "Conversa com Ana", resumo: "Você conversou longamente sobre o currículo da pessoa mentorada." },
      { numero: 3, titulo: "Momento difícil", resumo: "A pessoa mentorada contou da ansiedade antes das provas da escola." },
      { numero: 2, titulo: "Fora da lista", resumo: "Um encontro que não estava nas notas enviadas ao modelo nesta rodada." },
      { numero: 1, titulo: "Plano — novo", resumo: "Vocês combinaram um plano novo para o currículo nas próximas semanas." },
    ];
    expect(resumosValidos(JSON.stringify({ encontros: itens }), notas(), numeros)).toBeNull();
  });

  it("menos de dois resumos válidos: sem resumo", () => {
    const um = JSON.stringify({ encontros: [JSON.parse(JSON_BOM).encontros[0]] });
    expect(resumosValidos(um, notas(), numeros)).toBeNull();
    expect(resumosValidos("não sei", notas(), numeros)).toBeNull();
  });
});

describe("aplicação na edição", () => {
  it("insere a tela de registros resumida com a pergunta própria", () => {
    const resumo = resumosValidos(JSON_BOM, notas(), [1, 3])!;
    const original = cargaMentor();
    const carga = cargaComRegistrosResumidos(original, { d1: resumo });
    const telas = agruparCenasEmTelas(montarSequenciaDaEdicao(carga).cenas);
    const registros = telas.find((t) => t.tipo === "registros");
    expect(registros).toBeDefined();
    expect(perguntaDaTela(registros!).join(" ")).toBe("Das suas anotações, o que mais marcou?");
    // dados (e com eles fatos e hash) não mudam
    expect(carga.jornadas).toBe(original.jornadas);
  });

  it("a publicada devolve o resumo por dupla e ignora registros comuns", () => {
    const resumo = resumosValidos(JSON_BOM, notas(), [1, 3])!;
    const base = montarSequenciaDaEdicao(cargaComRegistrosResumidos(cargaMentor(), { d1: resumo }));
    const montagem = { sequencia: base.cenas, copyPorCapitulo: base.copyPorCapitulo };
    expect(resumosDaMontagemPublicada(montagem)).toEqual({ d1: resumo });
    const comum = base.cenas.map((c) =>
      c.tipo === "momento" && c.momento.tipo === "registros"
        ? { ...c, momento: { ...c.momento, origem: undefined } }
        : c,
    );
    expect(resumosDaMontagemPublicada({ ...montagem, sequencia: comum })).toBeNull();
    expect(resumosDaMontagemPublicada(null)).toBeNull();
  });
});

describe("lote com resumo das notas", () => {
  const par = () => ({ pessoaId: "p1", papel: "mentor" as const, carga: cargaMentor() });
  const temRegistros = (r: Awaited<ReturnType<typeof executarLoteRetrospectiva>>) => {
    const d = r.dryRun[0];
    if (!d.ok) throw new Error(d.erro);
    return d.rascunho.sequencia.some(
      (c) => c.tipo === "momento" && c.momento.tipo === "registros",
    );
  };

  it("flag desligada: as notas nem são carregadas", async () => {
    const carregarNotas = vi.fn(async () => [notas()]);
    const r = await executarLoteRetrospectiva([par()], { carregarNotas });
    expect(carregarNotas).not.toHaveBeenCalled();
    expect(m.chamarModelo).not.toHaveBeenCalled();
    expect(temRegistros(r)).toBe(false);
  });

  it("flag ligada: o rascunho leva o resumo e abre versão nova pela hash", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta(JSON_BOM));
    const registrar = vi.fn<RegistrarGeracao>(async () => ({ id: "v1" }));
    const cfgForte: IaConfig = {
      modelos: {
        forte: "forte-x",
        balanceado: "medio-x",
        fallbacks: ["fb-1", "forte-x"],
      },
      esforco: { rapido: "baixo", balanceado: "medio", forte: "alto" },
      roteamento: true,
      busca: "hibrida",
      plano: { plano: "go", diaRenovacao: null, tetos: {} },
    };
    const carregarIaConfig = vi.fn(async () => cfgForte);
    const sem = await executarLoteRetrospectiva([par()]);
    await executarLoteRetrospectiva([par()], {
      persistir: true,
      registrar,
      carregarNotas: async () => [notas()],
      carregarIaConfig,
    });
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    // O provedor da preview exige x-opencode-session: vai um id estável da dupla.
    expect(m.chamarModelo.mock.calls[0][1]).toBe("retro-notas:d1");
    // Teto de geração das notas: 60s (a geração real estourava os 12s antigos).
    expect(TIMEOUT_NOTAS_MS).toBe(60_000);
    expect(m.chamarModelo.mock.calls[0][2]).toMatchObject({ timeoutMs: TIMEOUT_NOTAS_MS, maxTokens: 10000 });
    // Tier forte da Liza: modelo/fallbacks/esforço vêm da cfg injetada, e
    // o loader roda uma vez por lote, nunca por dupla.
    expect(carregarIaConfig).toHaveBeenCalledTimes(1);
    expect(m.chamarModelo.mock.calls[0][2]).toMatchObject({
      modelo: "forte-x",
      esforco: "alto",
      fallbacks: ["fb-1", "medio-x"],
    });
    const montagem = JSON.stringify(registrar.mock.calls[0][0].montagem);
    expect(montagem).toContain("resumo-notas");
    expect(montagem).toContain("Ensaio em voz alta");
    // nota crua nunca vai para a montagem
    expect(montagem).not.toMatch(/travada|exemplo\.com|dinâmica de grupo/);
    const d0 = sem.dryRun[0];
    if (!d0.ok) throw new Error(d0.erro);
    expect(registrar.mock.calls[0][0].fontesHash).not.toBe(d0.rascunho.fontes_hash);
  });

  it("modelo falha ou responde fora do formato: fica sem resumo", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    m.chamarModelo.mockRejectedValueOnce(new Error("rede"));
    const falha = await executarLoteRetrospectiva([par()], { carregarNotas: async () => [notas()] });
    expect(temRegistros(falha)).toBe(false);
    m.chamarModelo.mockResolvedValueOnce(resposta("Resumo: foi ótimo"));
    const fora = await executarLoteRetrospectiva([par()], { carregarNotas: async () => [notas()] });
    expect(temRegistros(fora)).toBe(false);
  });

  it("motivo observável: validador_recusou e poucos encontros nos contadores e no log", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      m.chamarModelo.mockResolvedValueOnce(resposta("não sei"));
      const recusado = await executarLoteRetrospectiva([par()], {
        persistir: true,
        registrar: async () => ({ id: "v1" }),
        carregarNotas: async () => [notas()],
      });
      expect(recusado.contadoresResumoIA.validador_recusou).toBe(1);
      expect(recusado.contadoresResumoIA.ok).toBe(0);
      const linha = log.mock.calls
        .map((c) => String(c[0]))
        .find((s) => s.startsWith("retro-resumo-ia:"));
      expect(linha).toBe('retro-resumo-ia: {"validador_recusou":1}');

      log.mockClear();
      const poucas = {
        ...notas(),
        encontros: [notas().encontros[0]],
      };
      const semEncontros = await executarLoteRetrospectiva([par()], {
        persistir: true,
        registrar: async () => ({ id: "v1" }),
        carregarNotas: async () => [poucas],
      });
      expect(m.chamarModelo).toHaveBeenCalledTimes(1);
      expect(semEncontros.contadoresResumoIA.poucos_encontros_prompt).toBe(1);
    } finally {
      log.mockRestore();
    }
  });

  it("jovem nunca passa pelo resumo", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    const carregarNotas = vi.fn(async () => [notas()]);
    await executarLoteRetrospectiva([{ ...par(), papel: "jovem" as const }], { carregarNotas });
    expect(carregarNotas).not.toHaveBeenCalled();
  });
});

describe("leitura viva do mentor", () => {
  it("reaplica o resumo da versão publicada sem chamar o modelo", async () => {
    const resumo = resumosValidos(JSON_BOM, notas(), [1, 3])!;
    const base = montarSequenciaDaEdicao(cargaComRegistrosResumidos(cargaMentor(), { d1: resumo }));
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { sequencia: base.cenas, copyPorCapitulo: base.copyPorCapitulo },
      versao: 1,
    });
    m.carregarRetroMentor.mockResolvedValue(cargaMentor());
    const cenas = await tentarSequenciaEdicaoAgregadaMentor();
    expect(m.chamarModelo).not.toHaveBeenCalled();
    const registros = agruparCenasEmTelas(cenas!).find((t) => t.tipo === "registros");
    expect(registros).toMatchObject({ registros: { origem: "resumo-notas" } });
  });

  it("dupla diferente na publicada: nada de resumo", async () => {
    const resumo = resumosValidos(JSON_BOM, notas(), [1, 3])!;
    const base = montarSequenciaDaEdicao(
      cargaComRegistrosResumidos(cargaMentor("d-antiga"), { "d-antiga": resumo }),
    );
    m.lerPublicadaDoLeitor.mockResolvedValue({
      montagem_cenas: { sequencia: base.cenas, copyPorCapitulo: base.copyPorCapitulo },
      versao: 1,
    });
    m.carregarRetroMentor.mockResolvedValue(cargaMentor("d-nova"));
    const cenas = await tentarSequenciaEdicaoAgregadaMentor();
    expect(agruparCenasEmTelas(cenas!).some((t) => t.tipo === "registros")).toBe(false);
  });
});
