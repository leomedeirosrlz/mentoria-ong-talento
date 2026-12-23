// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BotaoShader } from "@/components/retrospectiva/botao-shader";
import { CenaCardFinal } from "@/components/retrospectiva/cena-card-final";
import { CARTAZ_INICIAL } from "@/components/retrospectiva/cartaz-impresso";
import { obterDadosRetroDemo } from "@/components/retrospectiva/fixtures-demo";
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
    getUniformLocation: vi.fn((_prog?: unknown, name?: string) => ({
      uniform: name ?? "",
    })),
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

  it("semHover mantém uHover em 0 mesmo após pointerenter/pointermove e marca data-sem-hover", async () => {
    const { gl } = webgl2Falso();
    const uHoverLoc = { uniform: "uHover" };
    gl.getUniformLocation.mockImplementation((_prog?: unknown, name?: string) =>
      name === "uHover" ? uHoverLoc : { uniform: name ?? "" },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      gl as unknown as RenderingContext,
    );
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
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

    const cwSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(148);
    const chSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(76);

    try {
      const m = montar(
        <BotaoShader variante="borda" borda="continua" semHover>
          Salvar PNG
        </BotaoShader>,
      );
      desmontar = m.desmontar;
      await act(async () => {});

      const btn = m.alvo.querySelector("button")!;
      expect(btn.getAttribute("data-sem-hover")).toBe("true");

      act(() => {
        btn.dispatchEvent(new MouseEvent("pointerenter", { bubbles: true, clientX: 20, clientY: 20 }));
        btn.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 40, clientY: 20 }));
      });

      const ultimaRaf = rafCallbacks.at(-1);
      expect(ultimaRaf).toBeDefined();
      gl.uniform1f.mockClear();
      act(() => {
        ultimaRaf?.(performance.now() + 100);
      });
      const chamadasHover = gl.uniform1f.mock.calls.filter(([loc]) => loc === uHoverLoc);
      expect(chamadasHover.length).toBeGreaterThan(0);
      for (const [, val] of chamadasHover) {
        expect(val).toBe(0);
      }
    } finally {
      cwSpy.mockRestore();
      chSpy.mockRestore();
      globalSolto.Image = imagemOriginal;
    }
  });

  it("CenaCardFinal: Compartilhar é o primário com shader semHover e Salvar PNG vira ícone secundário", async () => {
    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const salvar = m.alvo.querySelector<HTMLButtonElement>('[aria-label^="Salvar PNG"]');
    const compartilhar = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Compartilhar cartaz"]');
    expect(compartilhar).not.toBeNull();
    expect(compartilhar?.getAttribute("data-sem-hover")).toBe("true");
    expect(compartilhar?.textContent).toContain("Compartilhar");
    // baixar agora é só ícone: sem shader e sem texto visível
    expect(salvar).not.toBeNull();
    expect(salvar?.hasAttribute("data-sem-hover")).toBe(false);
    expect(salvar?.textContent?.trim()).toBe("");
  });

  it("pausa RAF fora da viewport via IntersectionObserver e reage a hover no desktop", async () => {
    const { gl } = webgl2Falso();
    const uHoverLoc = { uniform: "uHover" };
    gl.getUniformLocation.mockImplementation((_prog?: unknown, name?: string) =>
      name === "uHover" ? uHoverLoc : { uniform: name ?? "" },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      gl as unknown as RenderingContext,
    );

    const rafCallbacks: FrameRequestCallback[] = [];
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    let ioCallback: IntersectionObserverCallback | null = null;
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {}
    }
    const ioOriginal = globalThis.IntersectionObserver;
    (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeIO;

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

    const cwSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(148);
    const chSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(76);

    try {
      const m = montar(
        <BotaoShader variante="borda" borda="continua">
          Salvar PNG
        </BotaoShader>,
      );
      desmontar = m.desmontar;
      await act(async () => {});

      const btn = m.alvo.querySelector("button")!;
      expect(btn.getAttribute("data-sem-hover")).toBeNull();

      // Hover desktop (mouse) eleva uHover > 0
      act(() => {
        const enter = new MouseEvent("pointerover", { bubbles: true, clientX: 30, clientY: 20 });
        Object.defineProperty(enter, "pointerType", { value: "mouse" });
        btn.dispatchEvent(enter);
      });
      gl.uniform1f.mockClear();
      act(() => {
        rafCallbacks.at(-1)?.(performance.now() + 100);
      });
      const hoverDesktop = gl.uniform1f.mock.calls.find(([loc]) => loc === uHoverLoc)?.[1];
      expect(hoverDesktop).toBeGreaterThan(0);

      // Sair da viewport cancela RAF
      act(() => {
        ioCallback?.(
          [{ isIntersecting: false } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
      expect(cancelSpy).toHaveBeenCalled();
    } finally {
      cwSpy.mockRestore();
      chSpy.mockRestore();
      globalSolto.Image = imagemOriginal;
      (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = ioOriginal;
    }
  });

  it("liberarForaDaTela desmonta o canvas WebGL2 fora da viewport e remonta ao voltar", async () => {
    const { gl } = webgl2Falso();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      gl as unknown as RenderingContext,
    );
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const ioCallbacks: IntersectionObserverCallback[] = [];
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallbacks.push(cb);
      }
      observe() {}
      disconnect() {}
    }
    const ioOriginal = globalThis.IntersectionObserver;
    (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeIO;

    try {
      const m = montar(
        <BotaoShader variante="borda" borda="continua" liberarForaDaTela>
          Lembrar
        </BotaoShader>,
      );
      desmontar = m.desmontar;
      await act(async () => {});
      expect(m.alvo.querySelector("canvas")).not.toBeNull();
      expect(ioCallbacks.length).toBeGreaterThanOrEqual(1);

      act(() => {
        for (const cb of [...ioCallbacks]) {
          cb([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
        }
      });
      expect(m.alvo.querySelector("canvas")).toBeNull();

      act(() => {
        for (const cb of [...ioCallbacks]) {
          cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        }
      });
      expect(m.alvo.querySelector("canvas")).not.toBeNull();
    } finally {
      (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = ioOriginal;
    }
  });
});
