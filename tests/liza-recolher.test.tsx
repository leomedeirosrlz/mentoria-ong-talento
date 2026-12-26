// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { useRecolherAoDescer } from "@/components/liza/use-recolher";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function montar(ligado: boolean) {
  const alvo = document.createElement("div");
  function Sonda() {
    return <i>{useRecolherAoDescer(ligado) ? "recolhida" : "à vista"}</i>;
  }
  const raiz = createRoot(alvo);
  act(() => raiz.render(<Sonda />));
  return { ver: () => alvo.textContent, sair: () => act(() => raiz.unmount()) };
}
const rolar = (y: number) =>
  act(() => {
    Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    window.dispatchEvent(new Event("scroll"));
  });
afterEach(() => rolar(0));

it("sai da frente ao descer e volta ao subir ou no topo", () => {
  const { ver, sair } = montar(true);
  const visto = (y: number) => (rolar(y), ver());
  expect(visto(20)).toBe("à vista");
  expect(visto(200)).toBe("recolhida");
  // tremor do dedo não traz de volta
  expect(visto(190)).toBe("recolhida");
  expect(visto(150)).toBe("à vista");
  expect(visto(400)).toBe("recolhida");
  expect(visto(0)).toBe("à vista");
  sair();
});

it("no computador não recolhe", () => {
  const { ver, sair } = montar(false);
  rolar(500);
  expect(ver()).toBe("à vista");
  sair();
});
