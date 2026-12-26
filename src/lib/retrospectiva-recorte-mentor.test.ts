// Recorte do mentor: a Roda da Vida da jovem fica de fora e a tela "Que
// palavras você deixou no papel?" só cita o que o mentor escreveu à mão.
import { describe, expect, it } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import {
  podarDadosDoRecorteMentor,
  podarMomentosDoRecorteMentor,
} from "./retrospectiva-edicao";
import { textoDoProximoPasso } from "./retrospectiva";
import type { RetroMomento } from "./retrospectiva-momentos";

const registros = (
  trechos: { rotulo: string; texto: string }[],
  origem?: "resumo-notas",
): RetroMomento => ({
  tipo: "registros",
  sessao: false,
  encontros: [{ numero: 1, trechos }],
  ...(origem ? { origem } : {}),
});

describe("recorte do mentor", () => {
  it("tira a Roda da Vida dos momentos e dos dados", () => {
    const roda: RetroMomento = { tipo: "roda", inicial: null, formal: null, deltas: [] };
    expect(podarMomentosDoRecorteMentor([roda])).toEqual([]);
    const dados = {
      roda: { campos: [], inicial: null, formal: null },
      resumo: { mentoradoNome: "Ana" },
    } as unknown as DadosRetrospectiva;
    expect(podarDadosDoRecorteMentor(dados).roda).toBeNull();
  });

  it("atividade da lista fixa não é citação; a escrita à mão fica", () => {
    const [m] = podarMomentosDoRecorteMentor([
      registros([
        { rotulo: "O que rolou", texto: "Conversa de acompanhamento · Montamos o portfólio" },
        { rotulo: "Reflexões", texto: "nota interna" },
      ]),
    ]);
    expect(m).toMatchObject({
      encontros: [{ trechos: [{ rotulo: "O que rolou", texto: "Montamos o portfólio" }] }],
    });
    expect(
      podarMomentosDoRecorteMentor([
        registros([{ rotulo: "O que rolou", texto: "Orientação individual · Atividade prática" }]),
      ]),
    ).toEqual([]);
  });

  it("rótulo fixo de próximo passo não é citação; o detalhe escrito à mão fica", () => {
    expect(
      podarMomentosDoRecorteMentor([
        registros([
          { rotulo: "Próximo passo", texto: "Reforçar o conteúdo/atividade" },
        ]),
      ]),
    ).toEqual([]);
    const [m] = podarMomentosDoRecorteMentor([
      registros([
        { rotulo: "Próximo passo", texto: "Levar o portfólio pra imprimir" },
        { rotulo: "Próximo passo", texto: "Continuar o acompanhamento normalmente" },
      ]),
    ]);
    expect(m).toMatchObject({
      encontros: [
        {
          trechos: [
            { rotulo: "Próximo passo", texto: "Levar o portfólio pra imprimir" },
          ],
        },
      ],
    });
  });

  it("rótulo antigo e novo do retorno não viram citação do mentor", () => {
    for (const texto of ["Realizar novo feedback", "Dar um novo retorno"]) {
      expect(
        podarMomentosDoRecorteMentor([
          registros([{ rotulo: "Próximo passo", texto }]),
        ]),
      ).toEqual([]);
    }
    expect(textoDoProximoPasso({ proximo_passo: "novo_feedback" })).toBe(
      "Dar um novo retorno",
    );
  });

  it("o resumo revisado atravessa como está", () => {
    const resumo = registros([{ rotulo: "Ensaio", texto: "Vocês ensaiaram a entrevista." }], "resumo-notas");
    expect(podarMomentosDoRecorteMentor([resumo])).toEqual([resumo]);
  });
});
