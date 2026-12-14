// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import {
  borracha,
  soltarArrastoSheet,
  velocidadeDe,
} from "@/lib/sheet-drag";

describe("sheet-drag — física compartilhada de bottom-sheet e rubber band", () => {
  it("borracha cresce monotonicamente e respeita o teto max", () => {
    expect(borracha(0)).toBe(0);
    expect(borracha(-20)).toBe(0);
    const a = borracha(40, 56);
    const b = borracha(160, 56);
    const c = borracha(800, 56);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeLessThanOrEqual(56);
  });

  it("velocidadeDe usa apenas a cauda de ~100ms do gesto", () => {
    const v = velocidadeDe([
      { t: 0, dy: 0 },
      { t: 500, dy: 10 },
      { t: 550, dy: 60 },
      { t: 600, dy: 110 },
    ]);
    expect(v).toBeCloseTo(1, 2);
  });

  it("soltarArrastoSheet faz spring back e avisa fechar quando antesDeFechar retorna false", () => {
    const popup = document.createElement("div");
    document.body.appendChild(popup);
    const animateSpy = vi.fn();
    popup.animate = animateSpy;
    const fechar = vi.fn();

    soltarArrastoSheet(popup, 120, 0.8, fechar, {
      antesDeFechar: () => false,
    });

    // não jogou o modal pra fora da tela via WAAPI
    expect(animateSpy).not.toHaveBeenCalled();
    // devolveu o transform pro repouso com transição de mola
    expect(popup.style.transform).toBe("");
    expect(popup.style.transition).toContain("transform");
    // ainda dispara fechar() pro FormSurface exibir o avisoDescarte
    expect(fechar).toHaveBeenCalledTimes(1);
    popup.remove();
  });

  it("soltarArrastoSheet fecha quando antesDeFechar permite e reduced-motion está ativo", () => {
    const popup = document.createElement("div");
    document.body.appendChild(popup);
    const fechar = vi.fn();
    window.matchMedia = (() => ({
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    soltarArrastoSheet(popup, 120, 0.8, fechar, {
      antesDeFechar: () => true,
    });

    expect(fechar).toHaveBeenCalledTimes(1);
    expect(popup.style.transform).toBe("");
    popup.remove();
  });
});
