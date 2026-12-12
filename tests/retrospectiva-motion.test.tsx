// @vitest-environment jsdom

import { act, useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";
import { StoriesPlayer } from "@/components/retrospectiva/stories-player";
import { obterDadosRetroDemo } from "@/components/retrospectiva/fixtures-demo";
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";

const atualizarPonteiro = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/retrospectiva/shader-canvas", () => ({
  RetroShaderCanvas: ({
    onInstancia,
  }: {
    onInstancia?: (inst: InstanciaRetroShader | null) => void;
  }) => {
    useEffect(() => {
      onInstancia?.({
        atualizarCena: vi.fn(),
        atualizarProgressoCena: vi.fn(),
        dispararRipple: vi.fn(),
        atualizarPonteiro,
        atualizarDeslocamento: vi.fn(),
        definirAtivo: vi.fn(),
        definirTempoFixo: vi.fn(),
        capturarFrame: vi.fn(async () => null),
        lerEstado: vi.fn(),
        dispose: vi.fn(),
      } as unknown as InstanciaRetroShader);
      return () => onInstancia?.(null);
    }, [onInstancia]);
    return null;
  },
}));

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  atualizarPonteiro.mockReset();
  vi.useRealTimers();
});

function abrir(cena: string, parado = false) {
  const m = montar(
    <StoriesPlayer
      dados={obterDadosRetroDemo("completo")}
      cenaInicial={cena}
      forcarBackend={parado ? "poster" : "auto"}
    />,
  );
  desmontar = m.desmontar;
  return m.alvo;
}

function moverPonteiro(alvo: Element, tipo: "pointermove" | "pointerout", x: number, y: number) {
  const e = new MouseEvent(tipo, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    relatedTarget: null,
  });
  Object.defineProperties(e, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
    pointerType: { value: "mouse" },
  });
  act(() => alvo.dispatchEvent(e));
}

describe("motion e estabilidade da retrospectiva", () => {
  it("forma a logo com ritmo mais lento na abertura e ancora a Liza no pouso ao voltar", () => {
    vi.useFakeTimers();
    expect(ABERTURA.foco).toBeGreaterThanOrEqual(1200);
    expect(ABERTURA.fim).toBeLessThanOrEqual(4500);
    expect(ABERTURA.revelar).toBeLessThanOrEqual(ABERTURA.fim);

    const alvo = abrir("abertura");
    act(() => vi.advanceTimersByTime(4400));
    expect(alvo.querySelector("[data-fase]")?.getAttribute("data-fase")).toBe("convite");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("primeira_conversa");

    act(() => vi.advanceTimersByTime(500));
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("abertura");
    expect(alvo.querySelector('[class*="centroMarca"]')).toBeNull();
    const pouso = alvo.querySelector('[class*="pouso"]');
    expect(pouso?.querySelector("svg")).not.toBeNull();
  });

  it("conecta o parallax de ponteiro ao shader quando ativo e zera o custo em pausa ou movimento reduzido", () => {
    const alvo = abrir("intervalo");
    const palco = alvo.querySelector("main")!;
    vi.spyOn(palco, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 500,
      right: 1000,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    moverPonteiro(palco, "pointermove", 250, 125);
    expect(atualizarPonteiro).toHaveBeenLastCalledWith(0.25, 0.25);

    moverPonteiro(palco, "pointerout", 0, 0);
    expect(atualizarPonteiro).toHaveBeenLastCalledWith(0.5, 0.5);

    // Pausando manualmente, mover o ponteiro não chama o shader
    atualizarPonteiro.mockClear();
    act(() => clicar(alvo.querySelector('button[aria-pressed="false"]')!));
    moverPonteiro(palco, "pointermove", 800, 400);
    expect(atualizarPonteiro).not.toHaveBeenCalled();

    // Em modo parado (poster / reduced motion), mover o ponteiro também não chama o shader
    desmontar?.();
    const alvoParado = abrir("intervalo", true);
    const palcoParado = alvoParado.querySelector("main")!;
    moverPonteiro(palcoParado, "pointermove", 500, 250);
    expect(atualizarPonteiro).not.toHaveBeenCalled();
  });

  it("pula o prelúdio e aplica estado estático na escolha de lembrança quando parado", () => {
    const alvo = abrir("escolha", true);
    expect(alvo.querySelector('[data-preludio="true"]')).toBeNull();
    expect(alvo.querySelector('[data-parado="true"]')).not.toBeNull();

    const botao = alvo.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')!;
    const pathAntes = botao.querySelector<SVGPathElement>("svg path")!;
    expect(pathAntes.style.opacity).toBe("0");

    act(() => clicar(botao));
    const pathDepois = botao.querySelector<SVGPathElement>("svg path")!;
    expect(botao.getAttribute("aria-pressed")).toBe("true");
    expect(pathDepois.style.opacity).toBe("1");
  });

  it("revela a segunda linha de 'Uma conversa puxou a outra' sem estado oculto no modo parado", () => {
    const alvo = abrir("intervalo", true);
    const recorte = alvo.querySelector('[data-story="intervalo"] em [data-visivel]');
    expect(recorte?.getAttribute("data-visivel")).toBe("true");
    expect(recorte?.getAttribute("data-parado")).toBe("true");
  });
});
