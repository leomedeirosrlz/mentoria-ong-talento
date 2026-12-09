// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CenaCombinados } from "@/components/retrospectiva/cena-combinados";
import { montar } from "./dom";

let desmontar: (() => void) | undefined;

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
});

function dica(alvo: ParentNode) {
  return alvo.querySelector('[id^="dica-"] small')?.textContent ?? "";
}

describe("CenaCombinados", () => {
  it("troca a dica para continuar só no último combinado", () => {
    const m = montar(
      <CenaCombinados
        parado
        onContinuar={vi.fn()}
        itens={[
          { id: "c1", titulo: "Chegar no horário", status: "feito" },
          { id: "c2", titulo: "Avisar quando faltar", status: "em_aberto" },
        ]}
      />,
    );
    desmontar = m.desmontar;
    const pilha = m.alvo.querySelector('[aria-label="Pilha de combinados"]')!;

    expect(dica(m.alvo)).toContain("Arraste o papel pra virar");
    expect(dica(m.alvo)).not.toContain("Deslize pra cima pra continuar");

    act(() => {
      pilha.dispatchEvent(new KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      }));
    });

    expect(dica(m.alvo)).toContain("Deslize pra cima pra continuar");
    expect(dica(m.alvo)).not.toContain("Arraste o papel pra virar");
  });
});
