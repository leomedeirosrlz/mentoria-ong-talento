import { describe, expect, it } from "vitest";
import { MATRIZES, ORDEM_MATRIZES } from "@/lib/retrospectiva-shader/matrizes";
import { TINTAS, vidroDaEtapa, type EtapaRetroId } from "./arte-edicao";

describe("arte dos stories", () => {
  it("cada capítulo escolhe uma silhueta própria no shader e no pôster", () => {
    const etapas = Object.keys(TINTAS) as EtapaRetroId[];
    const desenhos = etapas.map((etapa) => {
      const cena = vidroDaEtapa(etapa, "Bia", false);
      expect(ORDEM_MATRIZES[cena.cenaIndex]).toBe(cena.id);
      return MATRIZES[cena.id].banho;
    });
    expect(new Set(desenhos).size).toBe(etapas.length);
  });
});
