import { describe, expect, it } from "vitest";
import { gerarSequenciaSuspense } from "./contador-flip";

describe("virada das placas de horas", () => {
  it.each([5, 10, 30, 38, 41, 100, 238])(
    "assenta em %i no último instante, sem saltos para trás",
    (alvo) => {
      const passos = gerarSequenciaSuspense(alvo, 2200);
      expect(passos.at(-1)).toEqual({ valor: alvo, instante: 2200 });
      for (let i = 1; i < passos.length; i++) {
        expect(passos[i].valor).toBeGreaterThan(passos[i - 1].valor);
        expect(passos[i].instante).toBeGreaterThan(passos[i - 1].instante);
      }
    },
  );
  it.each([0, 1])(
    "mostra o primeiro registro (%i) sem contagem artificial",
    (alvo) => {
      expect(gerarSequenciaSuspense(alvo, 2200)).toEqual([
        { valor: alvo, instante: 0 },
      ]);
    },
  );
});
