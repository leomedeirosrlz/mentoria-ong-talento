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

function webgl2Falso() {
  const texImage2D = vi.fn();
  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    LINK_STATUS: 0x8b82,
    TEXTURE_2D: 0x0de1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    LINEAR: 0x2601,
    REPEAT: 0x2901,
    RGB: 0x1907,
    UNSIGNED_BYTE: 0x1401,
    TEXTURE0: 0x84c0,
    TRIANGLES: 0x0004,
    COLOR_BUFFER_BIT: 0x4000,
    createProgram: vi.fn(() => ({})),
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    deleteShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    useProgram: vi.fn(),
    createVertexArray: vi.fn(() => ({})),
    deleteVertexArray: vi.fn(),
    deleteProgram: vi.fn(),
    createTexture: vi.fn(() => ({})),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    texImage2D,
    generateMipmap: vi.fn(),
    getUniformLocation: vi.fn(() => ({})),
    uniform1f: vi.fn(),
    uniform1i: vi.fn(),
    uniform2f: vi.fn(),
    uniform4f: vi.fn(),
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    bindVertexArray: vi.fn(),
    activeTexture: vi.fn(),
    drawArrays: vi.fn(),
    deleteTexture: vi.fn(),
  };
  return { gl, texImage2D };
}

describe("BotaoShader com textura em cache", () => {
  it("não lê disposed antes da declaração quando a imagem já está completa", async () => {
    const { gl, texImage2D } = webgl2Falso();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      gl as unknown as RenderingContext,
    );
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    class ImagemCacheada {
      complete = true;
      naturalWidth = 8;
      naturalHeight = 8;
      onload = null;
      onerror = null;
      src = "";
    }
    const globalSolto = globalThis as unknown as { Image: unknown };
    const imagemOriginal = globalSolto.Image;
    globalSolto.Image = ImagemCacheada;

    try {
      const m = montar(
        <BotaoShader variante="borda" borda="continua">
          Salvar PNG
        </BotaoShader>,
      );
      desmontar = m.desmontar;
      await act(async () => {});

      expect(texImage2D).toHaveBeenCalledTimes(1);
      expect(m.alvo.querySelector("canvas")).not.toBeNull();
    } finally {
      globalSolto.Image = imagemOriginal;
    }
  });
});
