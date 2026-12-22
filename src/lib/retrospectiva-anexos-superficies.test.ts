// E1/T2: resumo-anexos é lido como resumo em toda superfície — pergunta
// neutra (sem "anotou"), título de momentos, poda do mentor intacta e
// roteiro sem afirmar que o mentor escreveu o documento.
import { describe, expect, it } from "vitest";

import { dadosComPersona } from "./retrospectiva-apelido-ia.fixture";
import {
  agruparCenasEmTelas,
  perguntaDaTela,
  type TelaAgregada,
} from "./retrospectiva-agregada-telas";
import type { RetroCarga } from "./retrospectiva-carga";
import { podarMomentosDoRecorteMentor } from "./retrospectiva-edicao";
import { comporEdicaoRetrospectiva } from "./retrospectiva-edicao";
import { montarSequenciaDaEdicao } from "./retrospectiva-edicao-cenas";
import type { RetroMomento } from "./retrospectiva-momentos";
import { cargaComRegistrosResumidos } from "./retrospectiva-notas-ia";
import { apurarCapitulo, narrarCapitulo } from "./retrospectiva-roteiro";
import type { Trilha } from "./types";

const momentoAnexo: Extract<RetroMomento, { tipo: "registros" }> = {
  tipo: "registros",
  sessao: false,
  origem: "resumo-anexos",
  encontros: [
    {
      numero: 1,
      trechos: [
        { rotulo: "Currículo reescrito", texto: "Você ajudou a destravar o resumo do currículo." },
      ],
    },
  ],
};

function cargaMentor(): RetroCarga {
  const dados = {
    ...dadosComPersona(),
    resumo: { ...dadosComPersona().resumo, mentoradoNome: "a jovem" },
  };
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

describe("pergunta e título da tela de registros", () => {
  it("anexo: pergunta neutra dos registros, sem travessão nem 'anotou'", () => {
    const tela = {
      tipo: "registros",
      registros: momentoAnexo,
    } as unknown as TelaAgregada;
    const pergunta = perguntaDaTela(tela).join(" ");
    expect(pergunta).toBe("Dos seus registros, o que mais marcou?");
    expect(pergunta).not.toContain("—");
    expect(pergunta.toLowerCase()).not.toContain("anot");
  });

  it("agrupamento: título de momentos para resumo-anexos", () => {
    const carga = cargaComRegistrosResumidos(cargaMentor(), { d1: momentoAnexo });
    const telas = agruparCenasEmTelas(montarSequenciaDaEdicao(carga).cenas);
    const registros = telas.find((t) => t.tipo === "registros");
    expect(registros?.tituloAcessivel).toBe("Momentos que mais marcaram");
  });
});

describe("poda do recorte do mentor", () => {
  it("resumo-anexos atravessa intacto, como o de notas", () => {
    expect(podarMomentosDoRecorteMentor([momentoAnexo])).toEqual([momentoAnexo]);
  });
});

describe("roteiro da Liza", () => {
  it("abertura e fecho não dizem que o mentor escreveu o documento", () => {
    const capa: Extract<RetroMomento, { tipo: "capa" }> = {
      tipo: "capa",
      jovem: null,
      mentor: "Marta Mentor",
      trilha: "dpp",
      inicio: "2026-03-01",
      fim: "2026-03-03",
      fase: "parcial",
      emAndamento: true,
    };
    const numeros: Extract<RetroMomento, { tipo: "numeros" }> = {
      tipo: "numeros",
      realizados: 3,
      total: 16,
      duracao: null,
      sessao: false,
    };
    const fatos = apurarCapitulo([capa, numeros, momentoAnexo]);
    const falas = narrarCapitulo(
      fatos,
      "mentor",
      0,
      true,
      undefined,
      undefined,
      false,
      [],
      new Set<string>(),
    );
    const textos = falas.map((f) => f.texto).join("\n");
    expect(textos).toContain("Dos seus registros");
    expect(textos).not.toContain("Você anotou");
    expect(textos).not.toContain("Você escreveu");
    expect(textos).not.toContain("—");
  });
});
