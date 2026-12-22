// Anexos PDF do mentor como insumo do "como foi o ano" (Fase 1):
// higiene do prompt (nome/contato/nome-de-arquivo fora), skips com
// contador, validador anti-PII, edição do jovem sem anexo e flag
// desligada sem efeito. Molde de retrospectiva-notas-ia.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cargaComPersona, dadosComPersona } from "./retrospectiva-apelido-ia.fixture";
import type { RetroCarga } from "./retrospectiva-carga";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import { montarRascunhoDryRun } from "./retrospectiva-dry-run";
import type { Trilha } from "./types";

const m = vi.hoisted(() => ({
  chamarModelo: vi.fn(),
  providerConfigurado: vi.fn(),
}));
vi.mock("./ia/provider", () => ({
  chamarModelo: m.chamarModelo,
  providerConfigurado: m.providerConfigurado,
}));

import {
  anexosDoPrompt,
  montarPromptAnexos,
  resumosAnexosValidos,
  type AnexosDaDupla,
} from "./retrospectiva-anexos-ia";
import { gerarResumosDosAnexos } from "./retrospectiva-anexos-ia-server";
import { executarLoteRetrospectiva } from "./retrospectiva-lote";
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

function anexos(duplaId = "d1"): AnexosDaDupla {
  return {
    duplaId,
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    anexos: [
      {
        numero: 1,
        mime: "application/pdf",
        texto:
          "A Ana Luiza Souza reescreveu o currículo. Contato: ana.souza@exemplo.com, (11) 98888-7777. Veja https://exemplo.com/caso e o74251. CPF 123.456.789-09.",
      },
      {
        numero: 3,
        mime: "application/pdf",
        texto:
          "Ensaiaram a entrevista em voz alta e a pessoa mentorada respondeu com mais calma ao final do encontro.",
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

describe("(a) prompt sem nome, contato nem nome de arquivo", () => {
  it("higieniza o texto do PDF e ignora campo de nome plantado", () => {
    const entrada = {
      ...anexos(),
      anexos: anexos().anexos.map((a, i) =>
        // Campo extra plantado de propósito: o tipo nem aceita nome de
        // arquivo — se um dia ele vazar para cá, não pode chegar ao prompt.
        i === 0 ? { ...a, nomeArquivo: "relatorio-secreto-ana-luiza.pdf" } : a,
      ),
    } as unknown as AnexosDaDupla;
    const { encontros, contadores } = anexosDoPrompt(entrada);
    expect(contadores.usados).toBe(2);
    const prompt = JSON.stringify(montarPromptAnexos(encontros, false));
    expect(prompt).not.toMatch(/Ana|Luiza|Souza|Marta|exemplo\.com|98888|123\.456|relatorio-secreto/i);
    expect(prompt).toContain("[pessoa]");
    expect(prompt).toContain("[contato]");
    expect(prompt).toContain("reescreveu o currículo");
  });

  it("teto por pessoa corta a pilha do prompt", () => {
    const muitos: AnexosDaDupla = {
      ...anexos(),
      anexos: Array.from({ length: 20 }, (_, i) => ({
        numero: i + 1,
        mime: "application/pdf",
        texto: `Documento ${i} sobre o trabalho da dupla com o currículo e a entrevista.` ,
      })),
    };
    const { encontros, contadores } = anexosDoPrompt(muitos);
    const total = encontros.reduce((s, e) => s + e.texto.length, 0);
    expect(total).toBeLessThanOrEqual(6000);
    expect(contadores.usados).toBe(encontros.length);
  });
});

describe("(b) skips com contador", () => {
  it("imagem, PDF sem texto, ilegível e não-PDF saem sem quebrar", () => {
    const entrada: AnexosDaDupla = {
      ...anexos(),
      anexos: [
        { numero: 1, mime: "image/png", texto: null },
        { numero: 2, mime: "application/pdf", texto: "   " },
        { numero: 3, mime: "application/pdf", texto: null, ilegivel: true },
        { numero: 4, mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", texto: "docx não entra" },
        { numero: 5, mime: "application/pdf", texto: "Texto útil sobre o plano de estudos construído em conjunto." },
      ],
    };
    const { encontros, contadores } = anexosDoPrompt(entrada);
    expect(encontros.map((e) => e.numero)).toEqual([5]);
    expect(contadores).toMatchObject({
      usados: 1,
      imagensPuladas: 1,
      pdfsSemTexto: 1,
      pdfsIlegiveis: 1,
      outrosPulados: 1,
    });
  });
});

describe("validador da resposta", () => {
  it("aceita e ordena; recusa nome e assunto sensível na saída", () => {
    const r = resumosAnexosValidos(JSON_BOM, anexos().nomes, [1, 3], false);
    expect(r).toMatchObject({ tipo: "registros", origem: "resumo-anexos", sessao: false });
    expect(r!.encontros.map((e) => e.numero)).toEqual([1, 3]);

    const venenoso = JSON.stringify({
      encontros: [
        { numero: 1, titulo: "Conversa com Ana", resumo: "Você conversou longamente sobre o currículo da pessoa mentorada." },
        { numero: 3, titulo: "Crise de ansiedade", resumo: "A pessoa mentorada contou da ansiedade antes das provas da escola." },
      ],
    });
    expect(resumosAnexosValidos(venenoso, anexos().nomes, [1, 3], false)).toBeNull();
    expect(resumosAnexosValidos("não sei", anexos().nomes, [1, 3], false)).toBeNull();
  });
});

describe("(c) edição do jovem não recebe anexo", () => {
  it("gerarResumosDosAnexos recusa carga de jovem antes de tudo", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    const jovem = cargaComPersona();
    expect(await gerarResumosDosAnexos(jovem, [anexos()])).toBeNull();
    expect(m.chamarModelo).not.toHaveBeenCalled();
  });

  it("lote nem chama o carregador para papel jovem", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    const carregarAnexos = vi.fn(async () => [anexos()]);
    await executarLoteRetrospectiva(
      [{ pessoaId: "p1", papel: "jovem" as const, carga: cargaComPersona() }],
      { carregarAnexos },
    );
    expect(carregarAnexos).not.toHaveBeenCalled();
  });

  it("dry-run ignora anexosResumidos numa carga de jovem (defesa em profundidade)", () => {
    const resumo = resumosAnexosValidos(JSON_BOM, anexos().nomes, [1, 3], false)!;
    const rascunho = montarRascunhoDryRun(
      {
        pessoaId: "p1",
        papel: "jovem",
        carga: cargaComPersona(),
        anexosResumidos: { d1: resumo },
      },
      { geradoEm: "2026-12-22T00:00:00.000Z" },
    );
    const serializado = JSON.stringify(rascunho.sequencia);
    expect(serializado).not.toContain("resumo-anexos");
    expect(serializado).not.toContain("Ensaio em voz alta");
  });
});

describe("(d) flag desligada = comportamento idêntico", () => {
  const parMentor = () => ({
    pessoaId: "p1",
    papel: "mentor" as const,
    carga: cargaMentor(),
  });
  const GERADO = "2026-12-22T00:00:00.000Z";

  it("sem a flag, o carregador nem é chamado e o rascunho é o mesmo", async () => {
    const carregarAnexos = vi.fn(async () => [anexos()]);
    const semCarregador = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
    });
    const comCarregador = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
      carregarAnexos,
    });
    expect(carregarAnexos).not.toHaveBeenCalled();
    expect(m.chamarModelo).not.toHaveBeenCalled();
    expect(comCarregador.dryRun).toEqual(semCarregador.dryRun);
  });

  it("com a flag, o rascunho leva o resumo de anexo e a hash muda", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta(JSON_BOM));
    const registrar = vi.fn<RegistrarGeracao>(async () => ({ id: "v1" }));
    const sem = await executarLoteRetrospectiva([parMentor()], { geradoEm: GERADO });
    await executarLoteRetrospectiva([parMentor()], {
      persistir: true,
      registrar,
      geradoEm: GERADO,
      carregarAnexos: async () => [anexos()],
    });
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    expect(m.chamarModelo.mock.calls[0][1]).toBe("retro-anexos:d1");
    const montagem = JSON.stringify(registrar.mock.calls[0][0].montagem);
    expect(montagem).toContain("resumo-anexos");
    expect(montagem).toContain("Ensaio em voz alta");
    // texto cru do PDF nunca vai para a montagem
    expect(montagem).not.toMatch(/exemplo\.com|98888/);
    const d0 = sem.dryRun[0];
    if (!d0.ok) throw new Error(d0.erro);
    expect(registrar.mock.calls[0][0].fontesHash).not.toBe(d0.rascunho.fontes_hash);
  });

  it("modelo falha: fica sem resumo de anexo, sem quebrar o lote", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockRejectedValueOnce(new Error("rede"));
    const r = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
      carregarAnexos: async () => [anexos()],
    });
    const d = r.dryRun[0];
    if (!d.ok) throw new Error(d.erro);
    expect(JSON.stringify(d.rascunho.sequencia)).not.toContain("resumo-anexos");
  });
});
