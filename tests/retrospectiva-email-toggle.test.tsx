// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";

const mocks = vi.hoisted(() => ({
  definir: vi.fn(),
}));

vi.mock("@/lib/actions-retrospectiva-fila", () => ({
  definirEnvioEmailRetrospectiva: mocks.definir,
}));

import { EmailRetrospectivaToggle } from "@/components/retrospectiva/email-toggle";

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  vi.clearAllMocks();
});

function chave(alvo: HTMLElement): HTMLElement {
  const el = alvo.querySelector('[role="switch"]') as HTMLElement | null;
  expect(el).toBeTruthy();
  return el!;
}

describe("EmailRetrospectivaToggle", () => {
  it("mostra o estado inicial e alterna desligando com atualização otimista", async () => {
    mocks.definir.mockResolvedValue({ ok: true, ligado: false });
    const m = montar(<EmailRetrospectivaToggle ligadoInicial />);
    desmontar = m.desmontar;

    expect(m.alvo.textContent).toContain("E-mail de retrospectiva pronta");
    expect(m.alvo.textContent).toContain("Ligado");
    expect(chave(m.alvo).getAttribute("aria-checked")).toBe("true");

    await act(async () => clicar(chave(m.alvo)));
    expect(mocks.definir).toHaveBeenCalledWith(false);
    await act(async () => {});
    expect(m.alvo.textContent).toContain("Desligado");
    expect(chave(m.alvo).getAttribute("aria-checked")).toBe("false");
  });

  it("em erro reverte o estado otimista e mostra a mensagem em pt-BR", async () => {
    mocks.definir.mockResolvedValue({
      error: "Não consegui salvar a configuração de e-mail. Tente de novo.",
    });
    const m = montar(<EmailRetrospectivaToggle ligadoInicial={false} />);
    desmontar = m.desmontar;

    expect(m.alvo.textContent).toContain("Desligado");
    await act(async () => clicar(chave(m.alvo)));
    await act(async () => {});
    expect(mocks.definir).toHaveBeenCalledWith(true);
    expect(m.alvo.textContent).toContain("Desligado");
    expect(chave(m.alvo).getAttribute("aria-checked")).toBe("false");
    expect(m.alvo.querySelector('[role="alert"]')?.textContent).toContain(
      "Não consegui salvar a configuração de e-mail",
    );
  });
});
