// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { camadasDoEmblema, desenharEmblemaCanvas } from "@/components/retrospectiva/emblemas";
import { EmblemaDoApelido } from "@/components/retrospectiva/cenas-conversas";
import { montar } from "./dom";

const APELIDOS = ["carreira", "pessoal", "estudos", "convivencia", "projetos"];

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  desmontar = undefined;
});

describe("emblemas do apelido em papel recortado", () => {
  it("cada apelido tem o seu desenho e o resto cai na estrela do repertório", () => {
    const desenhos = APELIDOS.map((id) => camadasDoEmblema(id));
    expect(new Set(desenhos).size).toBe(APELIDOS.length);
    expect(camadasDoEmblema("qualquer")).toBe(camadasDoEmblema("repertorio"));
    expect(desenhos).not.toContain(camadasDoEmblema("repertorio"));
  });

  it("todo desenho tem papel com grão, cabe no quadrado de 96 e usa cor válida", () => {
    for (const id of [...APELIDOS, "repertorio"]) {
      const camadas = camadasDoEmblema(id);
      expect(camadas.some((c) => c.grao && !c.traco)).toBe(true);
      for (const c of camadas) {
        expect(c.d).toMatch(/^M/);
        expect(c.cor).toMatch(/^#[0-9a-f]{6}$/i);
        expect(c.d).not.toMatch(/NaN|undefined/);
        const numeros = (c.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        for (const n of numeros) expect(Math.abs(n)).toBeLessThanOrEqual(100);
      }
    }
  });

  it("a bússola tem agulha de duas cores e marcas dos quatro pontos", () => {
    const bussola = camadasDoEmblema("pessoal");
    const cores = bussola.map((c) => c.cor);
    expect(cores).toEqual(expect.arrayContaining(["#F3AD42", "#d9822b", "#75988a", "#3f694c"]));
    expect(bussola.some((c) => c.traco && c.d.includes("V27") && c.d.includes("H74"))).toBe(true);
  });

  it("a cena desenha o emblema em SVG com grão só nos recortes", () => {
    const m = montar(<EmblemaDoApelido id="pessoal" parado />);
    desmontar = m.desmontar;
    const svg = m.alvo.querySelector('svg[data-emblema="pessoal"]')!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const camadas = camadasDoEmblema("pessoal");
    const comGrao = camadas.filter((c) => c.grao && !c.traco).length;
    expect(svg.querySelectorAll('path[fill^="url(#"]').length).toBe(comGrao);
    expect(svg.querySelectorAll("path[stroke]").length).toBe(
      camadas.filter((c) => c.traco).length,
    );
  });

  it("o cartaz pinta as mesmas camadas no canvas", () => {
    const chamadas: string[] = [];
    vi.stubGlobal(
      "Path2D",
      class {
        constructor(public d: string) {}
      },
    );
    const ctx = {
      save: () => chamadas.push("save"),
      restore: () => chamadas.push("restore"),
      fill: () => chamadas.push("fill"),
      stroke: () => chamadas.push("stroke"),
    } as unknown as CanvasRenderingContext2D;
    desenharEmblemaCanvas(ctx, "carreira");
    const camadas = camadasDoEmblema("carreira");
    expect(chamadas.filter((c) => c === "fill").length).toBe(camadas.filter((c) => !c.traco).length);
    expect(chamadas.filter((c) => c === "stroke").length).toBe(camadas.filter((c) => c.traco).length);
    expect(chamadas.at(-1)).toBe("restore");
    vi.unstubAllGlobals();
  });
});
