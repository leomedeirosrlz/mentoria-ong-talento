// Anexos PDF do mentor como campo documento das notas (desenho A,
// E1/T1+T4): higiene do payload, prompt byte a byte sem anexo, uma
// chamada por dupla com as duas fontes, jovem sem anexo, ensaio sem
// provedor com contadores. Molde de retrospectiva-notas-ia.test.ts.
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
  mesclarNotasComAnexos,
  type AnexosDaDupla,
} from "./retrospectiva-anexos-ia";
import {
  encontrosDoPrompt,
  montarPromptNotas,
  resumosValidos,
  type NotasDaDupla,
} from "./retrospectiva-notas-ia";
import { gerarResumosDasNotas } from "./retrospectiva-notas-ia-server";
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
        numero: 3,
        tema: "Entrevista",
        reflexoes: "Ensaiamos a entrevista em voz alta e ela respondeu com calma.",
        observacoes: null,
        proximoPassoDetalhe: "Simular a dinâmica de grupo",
      },
    ],
  };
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
          "A Ana Luiza Souza reescreveu o currículo. Contato: ana.souza@exemplo.com, (11) 98888-7777. Veja https://exemplo.com/caso. CPF 123.456.789-09.",
      },
      {
        numero: 2,
        mime: "application/pdf",
        texto:
          "Plano de estudos construído em conjunto, com leitura semanal combinada entre a dupla.",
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

const UM_ITEM = JSON.stringify({
  encontros: [
    { numero: 1, titulo: "Currículo reescrito", resumo: "Você ajudou a destravar o resumo do currículo, reescrito em conjunto." },
  ],
});

beforeEach(() => {
  vi.resetAllMocks();
  m.providerConfigurado.mockReturnValue(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("(a) documento no payload das notas, sem nome/contato/nome-de-arquivo", () => {
  it("mescla higienizado, encontro só com documento entra, nome plantado não vaza", () => {
    const entrada = {
      ...anexos(),
      anexos: anexos().anexos.map((a, i) =>
        i === 0 ? ({ ...a, nomeArquivo: "relatorio-secreto-ana-luiza.pdf" } as never) : a,
      ),
    } as unknown as AnexosDaDupla;
    const { notas: mescladas } = mesclarNotasComAnexos([notas()], [entrada]);
    const encontros = encontrosDoPrompt(mescladas[0]);
    // encontro 2 só tinha documento: entra com o campo
    expect(encontros.map((e) => e.numero)).toEqual([1, 2, 3]);
    expect(encontros.find((e) => e.numero === 2)?.documento).toContain(
      "Plano de estudos construído em conjunto",
    );
    const payload = JSON.stringify(montarPromptNotas(encontros, false));
    // \bAna\b de propósito: "anotações" do system prompt não é nome.
    expect(payload).not.toMatch(/\bAna\b|Luiza|Souza|Marta|exemplo\.com|98888|123\.456|relatorio-secreto/i);
    expect(payload).toContain("[pessoa]");
    expect(payload).toContain("[contato]");
    expect(payload).toContain("campo documento");
  });

  it("sem anexo, o prompt é byte a byte o das notas", () => {
    const encontros = encontrosDoPrompt(notas());
    const prompt = montarPromptNotas(encontros, false);
    const esperado = [
      {
        numero: 1,
        tema: "Currículo",
        reflexoes: "A [pessoa] chegou travada, mas topou reescrever o resumo do currículo comigo.",
        observacoes: "Contato dela: [contato] e ([contato].",
      },
      {
        numero: 3,
        tema: "Entrevista",
        reflexoes: "Ensaiamos a entrevista em voz alta e ela respondeu com calma.",
        proximo_passo: "Simular a dinâmica de grupo",
      },
    ];
    expect(prompt[1].content).toBe(JSON.stringify({ encontros: esperado }));
    // system idêntico ao de um prompt sem documento (lista vazia)
    expect(prompt[0].content).toBe(montarPromptNotas([], false)[0].content);
    expect(prompt[0].content).not.toContain("campo documento");
  });
});

describe("adendo: documento enriquece nota rasa sem atropelar a voz", () => {
  const notasRasas = (): NotasDaDupla => ({
    duplaId: "d1",
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    encontros: [
      {
        numero: 1,
        tema: "Plano de estudos",
        reflexoes: "Foi um encontro bom.",
        observacoes: null,
        proximoPassoDetalhe: null,
      },
      {
        numero: 2,
        tema: "Revisão da semana",
        reflexoes: "Revisamos o plano de estudos da semana com calma e combinamos a leitura seguinte.",
        observacoes: null,
        proximoPassoDetalhe: null,
      },
    ],
  });
  const anexoComDetalhe = (): AnexosDaDupla => ({
    duplaId: "d1",
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    anexos: [
      {
        numero: 1,
        mime: "application/pdf",
        texto:
          "Dinâmica de grupo: a dupla montou cartazes coloridos e votou nas três prioridades do plano de estudos.",
      },
    ],
  });

  it("nota rasa + documento detalhado no mesmo encontro: detalhe chega ao resumo validado", async () => {
    // as duas flags: as notas são a fonte da voz, o documento enriquece
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    // Modelo mockado devolve o detalhe que está no documento, no tom de
    // segunda pessoa das notas. O teste prova a fiação (instrução,
    // payload por encontro e validação), não a inteligência do modelo.
    m.chamarModelo.mockResolvedValue(
      resposta(
        JSON.stringify({
          encontros: [
            {
              numero: 1,
              titulo: "Cartazes e prioridades",
              resumo:
                "Vocês montaram cartazes coloridos e votaram nas prioridades do plano de estudos, num encontro bom e participativo.",
            },
          ],
        }),
      ),
    );
    const registrar = vi.fn<RegistrarGeracao>(async () => ({ id: "v1" }));
    await executarLoteRetrospectiva(
      [{ pessoaId: "p1", papel: "mentor" as const, carga: cargaMentor() }],
      {
        persistir: true,
        registrar,
        geradoEm: "2026-12-22T00:00:00.000Z",
        carregarNotas: async () => [notasRasas()],
        carregarAnexos: async () => [anexoComDetalhe()],
      },
    );
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    const mensagens = m.chamarModelo.mock.calls[0][0] as { role: string; content: string }[];
    const sistema = mensagens[0].content;
    // diretriz do adendo: notas são a voz principal; documento detalha
    expect(sistema).toContain("fonte principal da voz do resumo");
    expect(sistema).toContain("só como complemento para detalhar o que as anotações trazem pobre");
    expect(sistema).toContain("não atropela nem substitui");
    expect(sistema).toContain("Não invente nada que não esteja nas anotações e no documento");
    // documento como campo do MESMO encontro da nota rasa, não bloco solto
    const usuario = JSON.parse(mensagens[1].content) as {
      encontros: { numero: number; reflexoes?: string; documento?: string }[];
    };
    const encontro1 = usuario.encontros.find((e) => e.numero === 1)!;
    expect(encontro1.reflexoes).toBe("Foi um encontro bom.");
    expect(encontro1.documento).toContain("cartazes coloridos");
    // o resumo final validado carrega o detalhe do documento, em tom de notas
    const montagem = JSON.stringify(registrar.mock.calls[0][0].montagem);
    expect(montagem).toContain("resumo-anexos");
    expect(montagem).toContain("Vocês montaram cartazes coloridos");
    expect(montagem).toContain("encontro bom e participativo");
  });

  it("sem documento, a instrução de enriquecimento não existe no prompt", () => {
    const prompt = montarPromptNotas(encontrosDoPrompt(notasRasas()), false);
    const sistema = prompt[0].content as string;
    expect(sistema).not.toContain("fonte principal da voz");
    expect(sistema).not.toContain("campo documento");
    expect(sistema).toContain("Não invente nada que não esteja nas notas.");
  });
});

describe("adendo 2 genérico: nome e problema pessoal do documento ficam fora", () => {
  const notasGenericas = (): NotasDaDupla => ({
    duplaId: "d1",
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    encontros: [
      {
        numero: 1,
        tema: "Plano de estudos",
        reflexoes: "Foi um encontro bom.",
        observacoes: null,
        proximoPassoDetalhe: null,
      },
      {
        numero: 2,
        tema: "Revisão da semana",
        reflexoes: "Revisamos o plano de estudos da semana com calma e combinamos a leitura seguinte.",
        observacoes: null,
        proximoPassoDetalhe: null,
      },
    ],
  });
  // Nome da jovem na frase genérica; detalhe pessoal identificável plantado
  // na frase seguinte do MESMO documento. O detalhe genérico (atividade)
  // tem de sobreviver; nome e problema pessoal, não.
  const anexoGenerico = (): AnexosDaDupla => ({
    duplaId: "d1",
    sessao: false,
    nomes: ["Ana Luiza Souza", "Marta Mentor"],
    anexos: [
      {
        numero: 1,
        mime: "application/pdf",
        texto:
          "Ana Luiza Souza montou cartazes coloridos com a dupla e votou nas três prioridades do plano de estudos. Em casa houve um conflito familiar grave e a Ana Luiza Souza começou acompanhamento de terapia por ansiedade, com diagnóstico registrado.",
      },
    ],
  });
  const VAZAMENTO = /\bAna\b|Luiza|Souza|terapia|ansiedade|conflito familiar|diagnóstico/i;

  it("seleção: frase sensível sai contada, detalhe genérico fica, nome vira marcador", () => {
    const { encontros, contadores } = anexosDoPrompt(anexoGenerico());
    expect(contadores.sensiveisPulados).toBe(1);
    expect(encontros).toHaveLength(1);
    expect(encontros[0].texto).toContain("cartazes coloridos");
    expect(encontros[0].texto).toContain("[pessoa]");
    expect(encontros[0].texto).not.toMatch(VAZAMENTO);
  });

  it("prompt e resumo final: sem nome nem detalhe pessoal, com o genérico", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockResolvedValue(
      resposta(
        JSON.stringify({
          encontros: [
            {
              numero: 1,
              titulo: "Cartazes e prioridades",
              resumo:
                "Vocês montaram cartazes coloridos e votaram nas prioridades do plano de estudos, num encontro bom e participativo.",
            },
          ],
        }),
      ),
    );
    const registrar = vi.fn<RegistrarGeracao>(async () => ({ id: "v1" }));
    const r = await executarLoteRetrospectiva(
      [{ pessoaId: "p1", papel: "mentor" as const, carga: cargaMentor() }],
      {
        persistir: true,
        registrar,
        geradoEm: "2026-12-22T00:00:00.000Z",
        carregarNotas: async () => [notasGenericas()],
        carregarAnexos: async () => [anexoGenerico()],
      },
    );
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    const mensagens = m.chamarModelo.mock.calls[0][0] as { role: string; content: string }[];
    // instrução do registro genérico presente no system (só com documento)
    expect(mensagens[0].content).toContain("registro genérico");
    expect(mensagens[0].content).toContain("sem nome próprio");
    expect(mensagens[0].content).toContain("sem detalhar problema pessoal");
    // payload que vai ao provedor: nem nome, nem o detalhe pessoal plantado
    expect(mensagens[1].content).not.toMatch(VAZAMENTO);
    expect(mensagens[1].content).toContain("cartazes coloridos");
    expect(r.contadoresAnexos.sensiveisPulados).toBe(1);
    // resumo final validado: genérico presente, vazamento ausente
    const montagem = JSON.stringify(registrar.mock.calls[0][0].montagem);
    expect(montagem).toContain("resumo-anexos");
    expect(montagem).toContain("Vocês montaram cartazes coloridos");
    expect(montagem).not.toMatch(VAZAMENTO);
  });

  it("modelo devolve nome e problema: o validador barra e nada vaza para o rascunho", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockResolvedValue(
      resposta(
        JSON.stringify({
          encontros: [
            {
              numero: 1,
              titulo: "Conversa com Ana",
              resumo:
                "A pessoa mentorada contou da ansiedade dela antes das provas da escola com a dupla.",
            },
          ],
        }),
      ),
    );
    const r = await executarLoteRetrospectiva(
      [{ pessoaId: "p1", papel: "mentor" as const, carga: cargaMentor() }],
      {
        persistir: true,
        registrar: async () => ({ id: "v1" }),
        geradoEm: "2026-12-22T00:00:00.000Z",
        carregarNotas: async () => [notasGenericas()],
        carregarAnexos: async () => [anexoGenerico()],
      },
    );
    const mensagens = m.chamarModelo.mock.calls[0][0] as { role: string; content: string }[];
    expect(mensagens[1].content).not.toMatch(VAZAMENTO);
    const d = r.dryRun[0];
    if (!d.ok) throw new Error(d.erro);
    const sequencia = JSON.stringify(d.rascunho.sequencia);
    expect(sequencia).not.toContain("resumo-anexos");
    expect(sequencia).not.toMatch(/Conversa com Ana|ansiedade/i);
  });
});

describe("(b) skips com contador na seleção", () => {
  it("imagem, sem texto, ilegível, não-PDF, excedido por teto", () => {
    const entrada: AnexosDaDupla = {
      ...anexos(),
      anexos: [
        { numero: 1, mime: "image/png", texto: null },
        { numero: 2, mime: "application/pdf", texto: "   " },
        { numero: 3, mime: "application/pdf", texto: null, ilegivel: true },
        { numero: 4, mime: "application/pdf", texto: null, excedidoTeto: true },
        { numero: 5, mime: "text/plain", texto: "não entra" },
        { numero: 6, mime: "application/pdf", texto: "Texto útil sobre o plano de estudos construído em conjunto." },
      ],
    };
    const { encontros, contadores } = anexosDoPrompt(entrada);
    expect(encontros.map((e) => e.numero)).toEqual([6]);
    expect(contadores).toMatchObject({
      usados: 1,
      imagensPuladas: 1,
      pdfsSemTexto: 1,
      pdfsIlegiveis: 1,
      outrosPulados: 1,
      excedidosPorTeto: 1,
    });
  });
});

describe("E1/T5 cortes sem viés", () => {
  it("teto de caracteres mantém o fim do ano", () => {
    // 20 encontros de ~600 chars higienizados: cabem ~10 no teto de 6000.
    const entrada: AnexosDaDupla = {
      ...anexos(),
      anexos: Array.from({ length: 20 }, (_, i) => ({
        numero: i + 1,
        mime: "application/pdf",
        texto: `Documento do encontro ${i + 1} sobre o plano de estudos construído em conjunto pela dupla ao longo do ano. `.repeat(6),
      })),
    };
    const { encontros, contadores } = anexosDoPrompt(entrada);
    const numeros = encontros.map((e) => e.numero);
    expect(numeros).toContain(20);
    expect(numeros).toContain(1);
    expect(contadores.excedidosPorTeto).toBeGreaterThan(0);
    const total = encontros.reduce((s, e) => s + e.texto.length, 0);
    expect(total).toBeLessThanOrEqual(6000);
  });
});

describe("E1/T7 sensível na entrada", () => {
  it("texto de saúde não vai ao provedor e é contado", () => {
    const entrada: AnexosDaDupla = {
      ...anexos(),
      anexos: [
        {
          numero: 1,
          mime: "application/pdf",
          texto: "Relatório de terapia: diagnóstico de ansiedade e depressão, uso de medicamento controlado.",
        },
        {
          numero: 2,
          mime: "application/pdf",
          texto: "Plano de estudos construído em conjunto, com leitura semanal combinada.",
        },
      ],
    };
    const { encontros, contadores } = anexosDoPrompt(entrada);
    expect(encontros.map((e) => e.numero)).toEqual([2]);
    expect(contadores.sensiveisPulados).toBe(1);
    const payload = JSON.stringify(encontros);
    expect(payload).not.toMatch(/ansiedade|terapia/i);
  });
});

describe("validador conforme a origem", () => {
  it("anexo: um resumo só vale e sai resumo-anexos; notas: exige dois", () => {
    const comAnexo = resumosValidos(UM_ITEM, notas(), [1, 3], "resumo-anexos");
    expect(comAnexo).toMatchObject({ tipo: "registros", origem: "resumo-anexos" });
    expect(resumosValidos(UM_ITEM, notas(), [1, 3])).toBeNull();
    const venenoso = JSON.stringify({
      encontros: [
        { numero: 1, titulo: "Conversa com Ana", resumo: "Você conversou longamente sobre o currículo da pessoa mentorada." },
      ],
    });
    expect(resumosValidos(venenoso, notas(), [1, 3], "resumo-anexos")).toBeNull();
  });
});

describe("(c) edição do jovem sem anexo, nas três camadas", () => {
  it("lote nem chama os carregadores para papel jovem", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    const carregarNotas = vi.fn(async () => [notas()]);
    const carregarAnexos = vi.fn(async () => [anexos()]);
    await executarLoteRetrospectiva(
      [{ pessoaId: "p1", papel: "jovem" as const, carga: cargaComPersona() }],
      { persistir: true, registrar: async () => ({ id: "v1" }), carregarNotas, carregarAnexos },
    );
    expect(carregarNotas).not.toHaveBeenCalled();
    expect(carregarAnexos).not.toHaveBeenCalled();
  });

  it("gerarResumosDasNotas recusa carga de jovem antes do modelo", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    const { notas: mescladas } = mesclarNotasComAnexos([notas()], [anexos()]);
    expect(await gerarResumosDasNotas(cargaComPersona(), mescladas, { anexos: true })).toBeNull();
    expect(m.chamarModelo).not.toHaveBeenCalled();
  });

  it("dry-run descarta resumo-anexos numa carga de jovem", () => {
    const resumo = resumosValidos(JSON_BOM, notas(), [1, 3], "resumo-anexos")!;
    const rascunho = montarRascunhoDryRun(
      {
        pessoaId: "p1",
        papel: "jovem",
        carga: cargaComPersona(),
        registrosResumidos: { d1: resumo },
      },
      { geradoEm: "2026-12-22T00:00:00.000Z" },
    );
    const serializado = JSON.stringify(rascunho.sequencia);
    expect(serializado).not.toContain("resumo-anexos");
    expect(serializado).not.toContain("Ensaio em voz alta");
  });
});

describe("(d) flags, uma chamada e ensaio sem provedor", () => {
  const parMentor = () => ({
    pessoaId: "p1",
    papel: "mentor" as const,
    carga: cargaMentor(),
  });
  const GERADO = "2026-12-22T00:00:00.000Z";

  it("flags desligadas: carregadores nem são chamados e o rascunho é idêntico", async () => {
    const carregarNotas = vi.fn(async () => [notas()]);
    const carregarAnexos = vi.fn(async () => [anexos()]);
    const semCarregador = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
    });
    const comCarregador = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
      carregarNotas,
      carregarAnexos,
    });
    expect(carregarNotas).not.toHaveBeenCalled();
    expect(carregarAnexos).not.toHaveBeenCalled();
    expect(m.chamarModelo).not.toHaveBeenCalled();
    expect(comCarregador.dryRun).toEqual(semCarregador.dryRun);
    expect(comCarregador.contadoresAnexos.usados).toBe(0);
  });

  it("só a flag de anexos basta: uma chamada, origem resumo-anexos, hash nova", async () => {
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
    expect(m.chamarModelo.mock.calls[0][1]).toBe("retro-notas:d1");
    const montagem = JSON.stringify(registrar.mock.calls[0][0].montagem);
    expect(montagem).toContain("resumo-anexos");
    // o anexo tinha os encontros 1 e 2: só o item 1 da resposta é permitido
    expect(montagem).toContain("Currículo reescrito");
    expect(montagem).not.toMatch(/exemplo\.com|98888/);
    const d0 = sem.dryRun[0];
    if (!d0.ok) throw new Error(d0.erro);
    expect(registrar.mock.calls[0][0].fontesHash).not.toBe(d0.rascunho.fontes_hash);
  });

  it("com as duas fontes, ambas vão no mesmo payload, numa chamada só", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockResolvedValue(resposta(JSON_BOM));
    await executarLoteRetrospectiva([parMentor()], {
      persistir: true,
      registrar: async () => ({ id: "v1" }),
      geradoEm: GERADO,
      carregarNotas: async () => [notas()],
      carregarAnexos: async () => [anexos()],
    });
    expect(m.chamarModelo).toHaveBeenCalledTimes(1);
    const payload = JSON.stringify(m.chamarModelo.mock.calls[0][0]);
    // texto das notas…
    expect(payload).toContain("Simular a dinâmica de grupo");
    // …e documento do anexo, no mesmo payload
    expect(payload).toContain("Plano de estudos construído em conjunto");
    expect(payload).toContain("documento");
  });

  it("ensaio (dry-run): baixa/extrai via carregador, zero modelo, devolve contadores", async () => {
    vi.stubEnv("RETROSPECTIVA_NOTAS_IA", "1");
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    const carregarNotas = vi.fn(async () => [notas()]);
    const carregarAnexos = vi.fn(async () => [
      {
        ...anexos(),
        anexos: [
          ...anexos().anexos,
          { numero: 4, mime: "image/jpeg", texto: null },
          { numero: 5, mime: "application/pdf", texto: "" },
        ],
      },
    ]);
    const r = await executarLoteRetrospectiva([parMentor()], {
      geradoEm: GERADO,
      carregarNotas,
      carregarAnexos,
    });
    expect(m.chamarModelo).not.toHaveBeenCalled();
    expect(carregarAnexos).toHaveBeenCalledTimes(1);
    // ensaio não precisa das notas: nem as carrega
    expect(carregarNotas).not.toHaveBeenCalled();
    expect(r.contadoresAnexos).toMatchObject({
      usados: 2,
      imagensPuladas: 1,
      pdfsSemTexto: 1,
    });
    const d = r.dryRun[0];
    if (!d.ok) throw new Error(d.erro);
    expect(JSON.stringify(d.rascunho.sequencia)).not.toContain("resumo-anexos");
  });

  it("modelo falha no persistir: fica sem resumo, lote inteiro de pé", async () => {
    vi.stubEnv("RETROSPECTIVA_ANEXOS_IA", "1");
    m.chamarModelo.mockRejectedValueOnce(new Error("rede"));
    const r = await executarLoteRetrospectiva([parMentor()], {
      persistir: true,
      registrar: async () => ({ id: "v1" }),
      geradoEm: GERADO,
      carregarAnexos: async () => [anexos()],
    });
    const d = r.dryRun[0];
    if (!d.ok) throw new Error(d.erro);
    expect(JSON.stringify(d.rascunho.sequencia)).not.toContain("resumo-anexos");
  });
});
