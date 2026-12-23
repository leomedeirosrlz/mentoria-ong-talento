// E1/T3: capítulos com resumo-anexos para o aviso da fila — só a origem
// de anexo conta, números deduplicados e ordenados por capítulo.
import { describe, expect, it } from "vitest";
import {
  capitulosComAnexo,
  rotuloAnexoNaFila,
} from "./retrospectiva-fila-progresso";

const cena = (
  indiceCapitulo: number,
  origem: string | undefined,
  numeros: number[],
) => ({
  tipo: "momento",
  indiceCapitulo,
  momento: {
    tipo: "registros",
    origem,
    encontros: numeros.map((numero) => ({ numero, trechos: [] })),
  },
});

describe("capitulosComAnexo", () => {
  it("só resumo-anexos, com números únicos por capítulo", () => {
    const sequencia = [
      cena(1, "resumo-anexos", [3, 1, 3]),
      cena(0, "resumo-notas", [2]),
      cena(1, "resumo-anexos", [2]),
      { tipo: "conector", indiceCapitulo: 1 },
      cena(2, undefined, [1]),
    ];
    expect(capitulosComAnexo(sequencia)).toEqual([
      { indiceCapitulo: 1, numeros: [1, 2, 3] },
    ]);
  });

  it("sem anexo: lista vazia e rótulo nulo", () => {
    expect(capitulosComAnexo([cena(0, "resumo-notas", [1])])).toEqual([]);
    expect(rotuloAnexoNaFila([])).toBeNull();
  });

  it("rótulo nomeia capítulo e encontros, sem travessão", () => {
    const rotulo = rotuloAnexoNaFila([
      { indiceCapitulo: 0, numeros: [2, 5] },
      { indiceCapitulo: 2, numeros: [1] },
    ]);
    expect(rotulo).toContain("capítulo 1 (encontros 2, 5)");
    expect(rotulo).toContain("capítulo 3 (encontros 1)");
    expect(rotulo).not.toContain("—");
  });
});
