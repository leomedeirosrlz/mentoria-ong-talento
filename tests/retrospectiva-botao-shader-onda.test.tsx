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

function glFalso() {
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, LINK_STATUS: 3, TEXTURE_2D: 4, TEXTURE_MIN_FILTER: 5,
    TEXTURE_MAG_FILTER: 6, TEXTURE_WRAP_S: 7, TEXTURE_WRAP_T: 8, LINEAR_MIPMAP_LINEAR: 9, LINEAR: 10,
    REPEAT: 11, RGB: 12, UNSIGNED_BYTE: 13, TEXTURE0: 14, TRIANGLES: 15, COLOR_BUFFER_BIT: 16,
    createProgram: vi.fn(() => ({})), createShader: vi.fn(() => ({})), shaderSource: vi.fn(),
    compileShader: vi.fn(), attachShader: vi.fn(), deleteShader: vi.fn(), linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true), useProgram: vi.fn(), createVertexArray: vi.fn(() => ({})),
    deleteVertexArray: vi.fn(), deleteProgram: vi.fn(), createTexture: vi.fn(() => ({})),
    bindTexture: vi.fn(), texParameteri: vi.fn(), texImage2D: vi.fn(), generateMipmap: vi.fn(),
    getUniformLocation: vi.fn((_p?: unknown, nome?: string) => ({ nome })),
    uniform1f: vi.fn(), uniform1i: vi.fn(), uniform2f: vi.fn(), uniform4f: vi.fn(), viewport: vi.fn(),
    clearColor: vi.fn(), clear: vi.fn(), bindVertexArray: vi.fn(), activeTexture: vi.fn(),
    drawArrays: vi.fn(), deleteTexture: vi.fn(),
  };
  return gl;
}

async function montarComGl() {
  const gl = glFalso();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as unknown as RenderingContext);
  const quadros: FrameRequestCallback[] = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
    quadros.push(cb);
    return quadros.length;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(148);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(76);
  const original = globalThis.Image;
  class ImagemPronta {
    complete = true; naturalWidth = 8; naturalHeight = 8; onload = null; onerror = null; src = "";
  }
  (globalThis as unknown as { Image: unknown }).Image = ImagemPronta;
  const m = montar(<BotaoShader variante="borda" borda="continua" semHover>Salvar PNG</BotaoShader>);
  desmontar = () => {
    m.desmontar();
    (globalThis as unknown as { Image: unknown }).Image = original;
  };
  await act(async () => {});
  const btn = m.alvo.querySelector("button")!;
  const desenhar = (ms: number) => {
    gl.uniform4f.mockClear();
    act(() => quadros.at(-1)?.(performance.now() + ms));
    const ondas = new Map<string, number[]>();
    for (const [loc, ...v] of gl.uniform4f.mock.calls as unknown as [{ nome?: string }, ...number[]][]) {
      if (loc.nome?.startsWith("uOnda")) ondas.set(loc.nome, v);
    }
    return ondas;
  };
  return { btn, desenhar };
}

describe("BotaoShader: onda de toque", () => {
  it("sem pressão nenhuma onda fica ativa", async () => {
    const { desenhar } = await montarComGl();
    const ondas = desenhar(100);
    expect(ondas.size).toBe(4);
    for (const v of ondas.values()) expect(v[3]).toBe(0);
  });

  it("pointerdown solta uma onda no ponto tocado sem impedir o clique", async () => {
    const onClick = vi.fn();
    const { btn, desenhar } = await montarComGl();
    btn.addEventListener("click", onClick);
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 148, height: 76, right: 148, bottom: 76, x: 0, y: 0, toJSON: () => ({}),
    });
    act(() => {
      btn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 37, clientY: 38 }));
      btn.click();
    });
    expect(onClick).toHaveBeenCalledTimes(1);
    const ondas = desenhar(40);
    const ativas = [...ondas.values()].filter((v) => v[3] === 1);
    expect(ativas).toHaveLength(1);
    expect(ativas[0][0]).toBeLessThan(0);
    expect(ativas[0][2]).toBeGreaterThanOrEqual(0);
    expect(ativas[0][2]).toBeLessThan(1);
  });

  it("Enter e Espaço soltam onda do centro; cliques seguidos usam slots diferentes", async () => {
    const { btn, desenhar } = await montarComGl();
    act(() => {
      btn.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
      btn.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: " " }));
      btn.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a" }));
    });
    const ativas = [...desenhar(20).values()].filter((v) => v[3] === 1);
    expect(ativas).toHaveLength(2);
    for (const v of ativas) {
      expect(v[0]).toBe(0);
      expect(v[1]).toBe(0);
    }
  });

  it("após a duração a onda se apaga", async () => {
    const { btn, desenhar } = await montarComGl();
    act(() => {
      btn.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    });
    const ondas = desenhar(1200);
    for (const v of ondas.values()) expect(v[3]).toBe(0);
  });
});
