// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VitrineKit3D } from "@/components/campanha/shared/vitrine-kit-3d";
import type { OpcoesMountKitViewer3D } from "@/lib/campanha/viewer-3d/viewer-engine";
import { assentar, botao, clicar, montar } from "../dom";

const mocks = vi.hoisted(() => ({
  mountKitViewer: vi.fn(),
  irParaFoco: vi.fn(),
  dispose: vi.fn(),
  trackCampanha: vi.fn(),
}));

vi.mock("@/lib/campanha/viewer-3d/viewer-engine", () => ({
  mountKitViewer: async (
    canvas: HTMLCanvasElement,
    opcoes: OpcoesMountKitViewer3D
  ) => {
    mocks.mountKitViewer(canvas, opcoes);
    opcoes.onFirstFrame?.({
      nivel: opcoes.nivelInicial,
      renderCalls: 1,
      triangles: 100,
      geometriesMemory: 1,
      texturesMemory: 1,
      firstFrameMs: 10,
      p95FrameMs: 10,
      dprEfetivo: 1,
      ativoNoLoop: false,
    });
    return {
      irParaFoco: mocks.irParaFoco,
      girarPasso: vi.fn(),
      aproximarPasso: vi.fn(),
      lerTelemetria: vi.fn(),
      dispose: mocks.dispose,
    };
  },
}));

vi.mock("@/components/campanha/shared/telemetria", () => ({
  trackCampanha: mocks.trackCampanha,
}));

let origGetContext: typeof HTMLCanvasElement.prototype.getContext;
let origDeviceMemory: PropertyDescriptor | undefined;
let desmontarAtual: (() => void) | null = null;

beforeEach(() => {
  mocks.mountKitViewer.mockClear();
  mocks.irParaFoco.mockClear();
  mocks.dispose.mockClear();
  mocks.trackCampanha.mockClear();

  origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = ((type: string) => {
    if (type === "webgl2") {
      return {
        getExtension: () => ({ loseContext: () => {} }),
      } as unknown as RenderingContext;
    }
    return null;
  }) as typeof HTMLCanvasElement.prototype.getContext;

  origDeviceMemory = Object.getOwnPropertyDescriptor(navigator, "deviceMemory");
  Object.defineProperty(navigator, "deviceMemory", {
    configurable: true,
    value: 8,
  });
});

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
  HTMLCanvasElement.prototype.getContext = origGetContext;
  if (origDeviceMemory) {
    Object.defineProperty(navigator, "deviceMemory", origDeviceMemory);
  } else {
    delete (navigator as { deviceMemory?: number }).deviceMemory;
  }
});

describe("VitrineKit3D — identidade de cenaMount em T2 vs remount de kit/T1", () => {
  it("a prévia abre um item em 3D com pouca memória e economia de dados, mas respeita Ver foto", async () => {
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 2 });
    const connection = Object.getOwnPropertyDescriptor(navigator, "connection");
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
    try {
      const m = montar(<VitrineKit3D kit="completo" demo="previa" />);
      desmontarAtual = m.desmontar;
      await assentar();
      expect(mocks.mountKitViewer).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        nivelInicial: "T1", previaPublica: true, cena: expect.objectContaining({ modelo: "caderneta" }),
      }));
      act(() => clicar(botao(m.alvo, "Ver foto")));
      await assentar();
      expect(m.alvo.querySelector("canvas")).toBeNull();
    } finally {
      if (connection) Object.defineProperty(navigator, "connection", connection);
      else Reflect.deleteProperty(navigator, "connection");
    }
  });
  it("trocar foco em T2 apenas move a câmera sem remontar canvas nem chamar dispose", async () => {
    const m = montar(<VitrineKit3D kit="padrao" />);
    desmontarAtual = m.desmontar;
    await assentar();

    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(1);
    expect(mocks.dispose).toHaveBeenCalledTimes(0);
    const canvasInicial = m.alvo.querySelector("canvas");
    expect(canvasInicial).not.toBeNull();

    act(() => clicar(botao(m.alvo, "Caderneta")));
    await assentar();
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(1);
    expect(mocks.dispose).toHaveBeenCalledTimes(0);
    expect(m.alvo.querySelector("canvas")).toBe(canvasInicial);
    expect(mocks.irParaFoco).toHaveBeenCalledWith("caderneta");

    act(() => clicar(botao(m.alvo, "Estojo e canetas")));
    await assentar();
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(1);
    expect(mocks.dispose).toHaveBeenCalledTimes(0);
    expect(m.alvo.querySelector("canvas")).toBe(canvasInicial);
    expect(mocks.irParaFoco).toHaveBeenCalledWith("estojo");

    act(() => clicar(botao(m.alvo, "Conjunto")));
    await assentar();
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(1);
    expect(mocks.dispose).toHaveBeenCalledTimes(0);
    expect(mocks.irParaFoco).toHaveBeenLastCalledWith("conjunto");

    // Trocar de kit na mesma vitrine remonta em novo canvas com dispose da cena anterior
    m.atualizar(<VitrineKit3D kit="completo" />);
    await assentar();
    expect(mocks.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(2);
    const canvasNovo = m.alvo.querySelector("canvas");
    expect(canvasNovo).not.toBeNull();
    expect(canvasNovo).not.toBe(canvasInicial);
  });

  it("em T1 continua exibindo foto no Conjunto e remontando 1 GLB por item", async () => {
    Object.defineProperty(navigator, "deviceMemory", {
      configurable: true,
      value: 2,
    });

    const m = montar(<VitrineKit3D kit="padrao" />);
    desmontarAtual = m.desmontar;
    await assentar();

    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(0);
    expect(m.alvo.querySelector("canvas")).toBeNull();

    act(() => clicar(botao(m.alvo, "Caderneta")));
    await assentar();
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(1);
    const canvasCaderneta = m.alvo.querySelector("canvas");

    act(() => clicar(botao(m.alvo, "Estojo e canetas")));
    await assentar();
    expect(mocks.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.mountKitViewer).toHaveBeenCalledTimes(2);
    expect(m.alvo.querySelector("canvas")).not.toBe(canvasCaderneta);
  });
});
