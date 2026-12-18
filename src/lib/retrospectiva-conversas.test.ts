import { describe, expect, it } from "vitest";
import { aberturaDaTurma, conversasDaDupla } from "./retrospectiva-conversas";
import { sequenciaComMarcos } from "@/components/retrospectiva/contador-flip";

describe("o que voltou nas conversas", () => {
  it("cruza a marcação da jovem com o tema registrado, uma vez por categoria e encontro realizado", () => {
    const dados = conversasDaDupla(
      [
        { numero: 1, tema: "Currículo e entrevistas" },
        { numero: 2, tema: "Rotina" },
        { numero: 3, tema: null },
      ],
      [
        { numero: 1, temas: ["carreira", "carreira"] },
        { numero: 2, temas: ["carreira"] },
        { numero: 8, temas: ["estudos"] },
      ],
    );
    expect(dados.assuntos).toEqual([
      { id: "carreira", tema: "Carreira", encontros: 2, numeros: [1, 2] },
      { id: "pessoal", tema: "Desenvolvimento pessoal", encontros: 1, numeros: [2] },
    ]);
    expect(dados.persona?.nome).toBe("Abre-caminhos");
  });
  it("preserva empates e só dá apelido a partir de recorrência", () => {
    expect(
      conversasDaDupla([{ numero: 1, tema: "Estudos" }]).persona,
    ).toBeNull();
    expect(
      conversasDaDupla([
        { numero: 1, tema: "Currículo e estudos" },
        { numero: 2, tema: "Escola e emprego" },
      ]).persona?.id,
    ).toBe("repertorio");
    expect(
      conversasDaDupla([{ numero: 1, tema: "Projeto de vida" }]).assuntos.map(
        (a) => a.id,
      ),
    ).toEqual(["pessoal"]);
    expect(conversasDaDupla([{ numero: 1, tema: "Bate-papo" }])).toEqual({
      assuntos: [],
      persona: null,
    });
  });
  it("usa exclusivamente a abertura oficial datada", () => {
    const outros = [
      { tipo: "etapa_preparacao", titulo: "Inscrições", data: "2026-01-01" },
      { tipo: "encontro", titulo: "Início", data: "2026-01-21" },
    ];
    expect(aberturaDaTurma(outros)).toBeNull();
    expect(
      aberturaDaTurma([
        ...outros,
        { tipo: "etapa_preparacao", titulo: "Início", data: "2026-02-02" },
      ]),
    ).toBe("2026-02-02");
    // Outros nomes do mesmo marco no cronograma; vale o mais cedo.
    for (const titulo of ["Início da turma", "Abertura do programa", "Aula inaugural", "Kick-off"])
      expect(
        aberturaDaTurma([{ tipo: "etapa_preparacao", titulo, data: "2026-02-03" }]),
      ).toBe("2026-02-03");
    expect(
      aberturaDaTurma([
        { tipo: "etapa_preparacao", titulo: "Início da turma", data: "2026-02-09" },
        { tipo: "etapa_preparacao", titulo: "Abertura", data: "2026-02-02" },
      ]),
    ).toBe("2026-02-02");
    for (const titulo of ["Início das inscrições", "Inicialização"])
      expect(
        aberturaDaTurma([{ tipo: "etapa_preparacao", titulo, data: "2026-02-03" }]),
      ).toBeNull();
  });
  it("segura cada marco por mais de dois segundos e nunca zera as placas", () => {
    const passos = sequenciaComMarcos(38, [4, 12, 24], 1350);
    for (const marco of [4, 12, 24]) {
      const i = passos.findIndex((p) => p.valor === marco);
      expect(
        passos[i + 1].instante - passos[i].instante,
      ).toBeGreaterThanOrEqual(2200);
    }
    expect(passos.at(-1)?.valor).toBe(38);
    expect(
      passos.every((p, i) => i === 0 || p.valor > passos[i - 1].valor),
    ).toBe(true);
  });
});
