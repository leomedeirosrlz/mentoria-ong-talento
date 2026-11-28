// @vitest-environment jsdom

// A grade em 320px rola pros lados. No touch, pintar no pointerdown marcava
// disponibilidade antes de o navegador decidir se o gesto era scroll. O tap
// alterna no pointerup, com limite de movimento; o deslize pertence à rolagem.

import { describe, expect, it, vi } from "vitest";
import { act } from "react";

import { CampoDisponibilidade } from "@/components/campos-pessoais";
import { montar } from "./dom";

// jsdom não implementa captura de ponteiro; o gesto de mouse consulta a API
const proto = window.HTMLElement.prototype as unknown as {
  hasPointerCapture?: () => boolean;
  releasePointerCapture?: () => void;
};
proto.hasPointerCapture ??= () => false;
proto.releasePointerCapture ??= () => {};

function ponteiro(
  el: Element,
  tipo: "pointerdown" | "pointerup" | "pointercancel",
  { x = 0, y = 0, pointerType = "touch" } = {}
) {
  const ev = new MouseEvent(tipo, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperty(ev, "pointerType", { value: pointerType });
  Object.defineProperty(ev, "isPrimary", { value: true });
  Object.defineProperty(ev, "pointerId", { value: 1 });
  act(() => {
    el.dispatchEvent(ev);
  });
}

const celula = (alvo: HTMLElement) =>
  [...alvo.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === "Segunda de manhã"
  )!;

describe("CampoDisponibilidade no touch", () => {
  it("não pinta no pointerdown; o tap alterna no pointerup", () => {
    const onChange = vi.fn();
    const { alvo, desmontar } = montar(
      <CampoDisponibilidade value={null} onChange={onChange} />
    );
    const c = celula(alvo);
    ponteiro(c, "pointerdown", { x: 10, y: 10 });
    expect(onChange).not.toHaveBeenCalled();
    ponteiro(c, "pointerup", { x: 12, y: 11 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      celulas: [{ dia: "seg", periodo: "manha" }],
    });
    desmontar();
  });

  it("deslize horizontal rola a grade sem marcar disponibilidade", () => {
    const onChange = vi.fn();
    const { alvo, desmontar } = montar(
      <CampoDisponibilidade value={null} onChange={onChange} />
    );
    const c = celula(alvo);
    ponteiro(c, "pointerdown", { x: 10, y: 10 });
    ponteiro(c, "pointerup", { x: -60, y: 10 });
    expect(onChange).not.toHaveBeenCalled();
    desmontar();
  });

  it("pointercancel limpa o toque e não alterna a célula", () => {
    const onChange = vi.fn();
    const { alvo, desmontar } = montar(
      <CampoDisponibilidade value={null} onChange={onChange} />
    );
    const c = celula(alvo);
    ponteiro(c, "pointerdown", { x: 10, y: 10 });
    ponteiro(c, "pointercancel", { x: 10, y: 10 });
    ponteiro(c, "pointerup", { x: 10, y: 10 });
    expect(onChange).not.toHaveBeenCalled();
    desmontar();
  });

  it("mouse continua pintando no pointerdown", () => {
    const onChange = vi.fn();
    const { alvo, desmontar } = montar(
      <CampoDisponibilidade value={null} onChange={onChange} />
    );
    ponteiro(celula(alvo), "pointerdown", {
      x: 10,
      y: 10,
      pointerType: "mouse",
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    desmontar();
  });
});
