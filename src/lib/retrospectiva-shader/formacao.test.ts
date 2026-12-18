import { describe, expect, it } from "vitest";
import { ORDEM_MATRIZES } from "./matrizes";
import { ABERTURA, ENTRADAS, escreverEntrada, restoDaEntrada, transformarPapel } from "./formacao";

describe("formação do vidro", () => {
  it("as duas camadas de cada capítulo assentam no mesmo desenho final em GPU e papel", () => {
    const uniformes = new Float32Array(64);
    for (const id of ORDEM_MATRIZES) {
      for (const luz of [false, true]) {
        expect(restoDaEntrada(id, 0, luz)).toBe(1);
        expect(restoDaEntrada(id, ENTRADAS[id].ms, luz)).toBe(0);
        expect(transformarPapel(id, ENTRADAS[id].ms, luz)).toBe("none");
      }
      escreverEntrada(uniformes, id, ENTRADAS[id].ms / 2);
      expect(uniformes[43]).toBeCloseTo(.5);
      expect([...uniformes].every(Number.isFinite)).toBe(true);
      escreverEntrada(uniformes, id, Infinity);
      expect(uniformes[43]).toBe(1);
    }
  });
  it("segura a luz junto da marca até a Liza se desprender do ponto", () => {
    for (const luz of [false, true]) {
      expect(restoDaEntrada("capa", ABERTURA.foco, luz)).toBe(restoDaEntrada("capa", ABERTURA.soltar, luz));
      expect(restoDaEntrada("capa", ABERTURA.chegar, luz)).toBeLessThan(.26);
    }
  });
});
