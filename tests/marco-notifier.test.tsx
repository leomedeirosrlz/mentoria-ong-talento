// @vitest-environment jsdom

// spec 042 — o marco da dupla: baseline em localStorage, primeira visita em
// silêncio, cartão no marco novo, visto só quando abre.

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions-selos", () => ({ salvarSelosDoPerfil: vi.fn() }));

import { MarcoNotifier } from "@/components/marco-notifier";
import { botao, clicar, esperar, montar } from "./dom";

const K = "realiza:marco:d1";
const monta = async (feitos: number) => {
  const t = montar(<MarcoNotifier duplaId="d1" feitos={feitos} total={16} />);
  await esperar(700);
  return t;
};

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
});

describe("MarcoNotifier", () => {
  it("primeira visita guarda em silêncio", async () => {
    const t = await monta(8);
    expect(t.alvo.textContent).toBe("");
    expect(localStorage.getItem(K)).toBe("8");
    t.desmontar();
  });

  it("marco cruzado vira cartão e só conta como visto ao abrir", async () => {
    localStorage.setItem(K, "7");
    const t = await monta(8);
    expect(t.alvo.textContent).toContain("Conquista nova");
    expect(localStorage.getItem(K)).toBe("7");
    act(() => clicar(botao(t.alvo, "Conquista nova")));
    await esperar(60);
    expect(document.querySelector("[role=dialog]")?.textContent).toContain(
      "Metade do caminho"
    );
    expect(localStorage.getItem(K)).toBe("8");
    t.desmontar();
  });

  it("correção que tira e devolve não comemora de novo", async () => {
    localStorage.setItem(K, "8");
    for (const feitos of [7, 8]) {
      const t = await monta(feitos);
      expect(t.alvo.textContent).toBe("");
      t.desmontar();
    }
  });
});
