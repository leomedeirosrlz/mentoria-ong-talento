import { describe, expect, it } from "vitest";
import { COMPETENCIAS_MENTOR, type FormularioCampo } from "./forms/schema";
import {
  COMPETENCIAS_CURTAS,
  itensDaAutoavaliacao,
  leituraDasCompetencias,
  movimentoDa,
} from "./retrospectiva-competencias";

const campos = COMPETENCIAS_MENTOR.map(
  (label, i) => ({ id: `comp_${i + 1}`, label, tipo: "select" }) as unknown as FormularioCampo,
);
const BEM = "Já faço bem";
const DEV = "Preciso desenvolver";

describe("competências do mentor na retrospectiva", () => {
  it("tem um nome curto para cada competência oficial, sem travessão", () => {
    expect(COMPETENCIAS_CURTAS).toHaveLength(COMPETENCIAS_MENTOR.length);
    for (const c of COMPETENCIAS_CURTAS) expect(c).not.toMatch(/[—–]/u);
  });

  it("lê cada competência nas duas aplicações e pula as sem marcação", () => {
    const itens = itensDaAutoavaliacao(
      campos,
      { respostas: { comp_1: DEV, comp_2: BEM, comp_3: DEV } },
      { respostas: { comp_1: BEM, comp_2: BEM, comp_4: BEM } },
    );
    expect(itens.map((i) => [i.id, i.inicio, i.fim])).toEqual([
      ["comp_1", false, true],
      ["comp_2", true, true],
      ["comp_3", false, null],
      ["comp_4", null, true],
    ]);
    expect(itens[0]).toMatchObject({ rotulo: COMPETENCIAS_MENTOR[0], curto: COMPETENCIAS_CURTAS[0] });
  });

  it("ignora campo que o instrumento não tem e aceita uma aplicação só", () => {
    const itens = itensDaAutoavaliacao(campos.slice(0, 2), null, {
      respostas: { comp_1: BEM, comp_2: DEV, comp_5: BEM },
    });
    expect(itens.map((i) => i.id)).toEqual(["comp_1", "comp_2"]);
    expect(itens.every((i) => movimentoDa(i) === "unica")).toBe(true);
  });

  it("classifica o movimento de cada competência", () => {
    expect(movimentoDa({ inicio: false, fim: true })).toBe("cresceu");
    expect(movimentoDa({ inicio: true, fim: true })).toBe("manteve");
    expect(movimentoDa({ inicio: false, fim: false })).toBe("desenvolvendo");
    expect(movimentoDa({ inicio: true, fim: false })).toBe("recuou");
  });

  it("a manchete conta só o que mudou, por extenso", () => {
    const item = (curto: string, inicio: boolean, fim: boolean) => ({
      id: curto, rotulo: curto, curto, inicio, fim,
    });
    expect(
      leituraDasCompetencias([item("A", false, true), item("B", false, true), item("C", true, true)]).manchete,
    ).toBe("Duas competências viraram “já faço bem”");
    expect(leituraDasCompetencias([item("Escuta atenta", false, true)]).manchete).toBe(
      "Escuta atenta virou “já faço bem”",
    );
    expect(leituraDasCompetencias([item("A", true, true), item("B", false, false)]).manchete).toBe(
      "Uma competência firme do começo ao fim",
    );
    expect(leituraDasCompetencias([item("A", false, false)]).manchete).toBe(
      "Seu jeito de orientar, do começo até agora",
    );
  });
});
