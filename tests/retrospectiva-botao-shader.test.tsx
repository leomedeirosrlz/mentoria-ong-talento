// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BotaoShader } from "@/components/retrospectiva/botao-shader";
import { montar } from "./dom";

let desmontar: (() => void) | undefined;

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  vi.restoreAllMocks();
});

describe("BotaoShader", () => {
  it("mantém overflow-visible, cápsula rounded-full e camadas de fallback na variante borda", async () => {
    const m = montar(
      <BotaoShader variante="borda" borda="continua" estatico>
        Salvar PNG
      </BotaoShader>,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector("button")!;
    expect(btn.className).toContain("overflow-visible");
    expect(btn.className).toContain("rounded-full");
    expect(btn.className).not.toContain("overflow-hidden");
    expect(btn.getAttribute("data-prisma")).toBe("impresso");
    expect(btn.getAttribute("data-borda")).toBe("continua");
    expect(btn.querySelector("canvas")).toBeNull();
    expect(btn.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(3);
  });

  it("ativa fallback CSS quando WebGL2 não está disponível", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const m = montar(
      <BotaoShader variante="borda" borda="continua">
        Salvar PNG
      </BotaoShader>,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector("button")!;
    expect(btn.getAttribute("data-prisma")).toBe("impresso");
    expect(btn.querySelector("canvas")).toBeNull();
    expect(btn.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(3);
  });

  it("respeita prefers-reduced-motion: reduce na variante borda", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion: reduce"),
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      const m = montar(
        <BotaoShader variante="borda" borda="continua">
          Salvar PNG
        </BotaoShader>,
      );
      desmontar = m.desmontar;
      await act(async () => {});

      const btn = m.alvo.querySelector("button")!;
      expect(btn.getAttribute("data-prisma")).toBe("impresso");
      expect(btn.querySelector("canvas")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it("preserva overflow-hidden na variante cetim sem camadas de halo", async () => {
    const m = montar(
      <BotaoShader variante="cetim" borda="toque" estatico>
        Ver retrospectiva
      </BotaoShader>,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector("button")!;
    expect(btn.className).toContain("overflow-hidden");
    expect(btn.className).toContain("rounded-full");
    expect(btn.getAttribute("data-prisma")).toBeNull();
    expect(btn.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(0);
  });
});
