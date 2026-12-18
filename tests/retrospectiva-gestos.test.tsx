// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";
import { StoriesPlayer } from "@/components/retrospectiva/stories-player";
import { obterDadosRetroDemo } from "@/components/retrospectiva/fixtures-demo";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/retrospectiva/shader-canvas", () => ({ RetroShaderCanvas: () => null }));

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  vi.useRealTimers();
});

function abrir(cena: string, parado = false, dados = obterDadosRetroDemo("completo")) {
  const m = montar(
    <StoriesPlayer
      dados={dados}
      cenaInicial={cena}
      forcarBackend={parado ? "poster" : "auto"}
    />,
  );
  desmontar = m.desmontar;
  return m.alvo;
}

function gesto(alvo: Element, tipo: string, x: number, y: number) {
  const e = new MouseEvent(tipo, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperties(e, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
    pointerType: { value: "touch" },
  });
  act(() => alvo.dispatchEvent(e));
}

describe("gestos da retrospectiva", () => {
  it("abre os encontros daquele tema e volta ao mesmo tema pelo teclado", () => {
    const alvo = abrir("assuntos", true);
    const botao = () => alvo.querySelector<HTMLButtonElement>('[data-assunto="carreira"]')!;
    act(() => clicar(botao()));
    const lista = alvo.querySelector('[aria-label="Encontros sobre Carreira"]')!;
    expect(lista.querySelectorAll("li")).toHaveLength(6);
    expect(lista.textContent).toContain("2 de abril · Encontro 4Primeiro rascunho do currículo");
    expect(lista.textContent).not.toContain("Organizando os estudos");
    const voltar = alvo.querySelector<HTMLButtonElement>('[data-tema-aberto="true"] button')!;
    act(() => voltar.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(alvo.querySelector('[data-tema-aberto="true"]')).toBeNull();
    expect(document.activeElement).toBe(botao());
    act(() => clicar(alvo.querySelector('[data-assunto="estudos"]')!));
    expect(alvo.querySelector('[aria-label="Encontros sobre Estudos"]')?.textContent).toContain("Balanço do primeiro semestre");
  });

  it("termina as batidas na mesma cena, inclusive após toques nas bordas e no meio", () => {
    vi.useFakeTimers();
    const alvo = abrir("primeira_conversa");
    const palco = alvo.querySelector("main")!;
    const mes = Array.from(alvo.querySelectorAll("span")).filter(e => e.textContent === "de fevereiro");
    expect(mes).toHaveLength(1);
    Object.defineProperty(palco, "hasPointerCapture", { value: () => false });
    act(() => vi.advanceTimersByTime(30_000));
    expect(alvo.querySelector("time")?.textContent).toBe("12 de fevereiro");
    expect(mes[0].isConnected).toBe(true);
    for (const x of [5, 180, 350]) {
      gesto(palco, "pointerdown", x, 415);
      gesto(palco, "pointerup", x, 415);
      act(() => clicar(palco));
    }
    act(() => vi.advanceTimersByTime(20_000));
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe(
      "primeira_conversa",
    );
  });

  it("mantém um só rótulo de mês ao atravessar o ano", () => {
    vi.useFakeTimers();
    const dados = obterDadosRetroDemo("completo");
    const primeiro = { ...dados.encontros[0], dataIso: "2026-01-03" };
    const alvo = abrir("primeira_conversa", false, {
      ...dados, inicioTurma: "2025-12-29", encontros: [primeiro],
    });
    const time = alvo.querySelector("time")!;
    const mes = time.parentElement!.lastElementChild!;
    expect(time.textContent).toBe("29 de dezembro de 2025");
    expect(mes.textContent).toBe("de dezembro de 2025");
    act(() => vi.advanceTimersByTime(6000));
    expect(time.textContent).toBe("3 de janeiro de 2026");
    expect(mes.textContent).toBe("de janeiro de 2026");
    expect(time.parentElement!.lastElementChild).toBe(mes);
  });

  it("permite revisitar as horas pelo mostrador e só mostra os minutos extras no total", async () => {
    const dados = obterDadosRetroDemo("completo");
    const alvo = abrir("encontros_horas", true, { ...dados, minutosEmDupla: 38 * 60 + 20 });
    await act(async () => {});
    const contador = alvo.querySelector("[data-valor]")!;
    for (const marca of [4, 12, 24, 38]) {
      act(() => clicar(contador.querySelector(`[aria-label="Rever o marco de ${marca} horas"]`)!));
      expect(contador.getAttribute("data-valor")).toBe(String(marca));
      const rotulo = contador.querySelector('[role="img"]')?.getAttribute("aria-label");
      expect(rotulo).toBe(marca === 38 ? "38 horas e 20 minutos em dupla" : `${marca} horas em dupla`);
    }
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("encontros_horas");
  });

  it("folheia nos dois eixos e entrega o deslize vertical ao story ao fim da pilha", () => {
    const alvo = abrir("combinados", true);
    const palco = alvo.querySelector("main")!;
    const pilha = alvo.querySelector('[aria-label="Pilha de combinados"]')!;
    Object.defineProperties(palco, {
      setPointerCapture: { value: () => {} },
      hasPointerCapture: { value: () => false },
    });
    Object.defineProperties(pilha, {
      clientWidth: { value: 300 },
      hasPointerCapture: { value: () => false },
    });
    function arrastar(x: number, y: number, fim = "pointerup") {
      gesto(pilha, "pointerdown", 180, 400);
      gesto(pilha, "pointermove", x, y);
      gesto(pilha, fim, x, y);
    }
    const nota = () => alvo.querySelector('[aria-live="polite"][aria-atomic]')?.textContent;
    act(() => clicar(pilha));
    arrastar(163, 400);
    arrastar(70, 403, "pointercancel");
    expect(nota()).toContain("Combinado 1 de 4");
    gesto(pilha, "pointerdown", 180, 400);
    gesto(pilha, "pointermove", 120, 435);
    // Telas touch emitem isto no filho quando o controle assume a captura implícita.
    gesto(pilha.querySelector("p")!, "lostpointercapture", 120, 435);
    gesto(pilha, "pointerup", 120, 435);
    expect(nota()).toContain("Combinado 2 de 4");
    arrastar(300, 395);
    expect(nota()).toContain("Combinado 1 de 4");
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("combinados");
    for (let i = 2; i <= 4; i++) {
      arrastar(182, 255);
      expect(nota()).toContain(`Combinado ${i} de 4`);
    }
    arrastar(182, 255);
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("roda");
  });

  it("passeia só pelas áreas da roda e fica na que a pessoa escolheu", () => {
    vi.useFakeTimers();
    const alvo = abrir("roda");
    act(() => vi.advanceTimersByTime(3500));
    const atual = () => alvo.querySelector('[data-rebobinando] button[aria-pressed="true"]')?.textContent;
    expect(atual()).toBe("Carreira");
    act(() => vi.advanceTimersByTime(3100));
    expect(atual()).toBe("Estudos");
    const rotina = Array.from(alvo.querySelectorAll("[data-rebobinando] button")).find(b => b.textContent === "Rotina")!;
    act(() => clicar(rotina));
    act(() => vi.advanceTimersByTime(40_000));
    expect(atual()).toBe("Rotina");
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("roda");
  });

  it("descola um combinado único e não deixa a inércia pular a roda", () => {
    vi.useFakeTimers();
    const dados = obterDadosRetroDemo("completo");
    const alvo = abrir("combinados", true, { ...dados, combinados: dados.combinados.slice(0, 1) });
    const rolar = (el: Element) => act(() => el.dispatchEvent(new WheelEvent("wheel", {
      deltaY: 48, bubbles: true, cancelable: true,
    })));
    rolar(alvo.querySelector('[aria-label="Pilha de combinados"]')!);
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("roda");
    act(() => vi.advanceTimersByTime(130));
    rolar(alvo.querySelector("main")!);
    expect(alvo.querySelector("[data-edicao]")?.getAttribute("data-edicao")).toBe("roda");
  });
});
