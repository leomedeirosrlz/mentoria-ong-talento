// @vitest-environment jsdom

// A régua mínima do registro: o Salvar sem conteúdo não vai ao servidor, leva
// à etapa das atividades e diz o que falta ali.

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const salvar = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/lib/actions", () => ({ salvarRegistro: () => salvar() }));
vi.mock("@/lib/tentativa-registro", () => ({
  iniciarTentativa: vi.fn(async () => null),
  atualizarTentativa: vi.fn(),
  concluirTentativa: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

import { RegistroForm } from "@/components/registro-form";
import { assentar, botao, clicar, esperar, montar } from "./dom";

afterEach(() => localStorage.clear());

describe("registro sem conteúdo", () => {
  it("Salvar mostra o que falta ao lado das atividades, e o aviso sai ao marcar", async () => {
    const m = montar(
      <RegistroForm encontroId="e-1" duplaId="d-1" evento={null} trilha="dpp" />
    );
    await assentar();
    await esperar();
    act(() => clicar(m.alvo.querySelector('input[name="avaliacao"]')!));
    for (let i = 0; i < 2; i++) {
      act(() => clicar(botao(m.alvo, "Avançar")));
      await assentar();
      await esperar();
    }
    act(() => clicar(botao(m.alvo, "Salvar registro")));
    await assentar();
    await esperar();
    expect(salvar).not.toHaveBeenCalled();
    const aviso = () =>
      m.alvo.querySelector('[data-campo="atividades"] [role="alert"]');
    expect(aviso()?.textContent).toContain("Preencha ao menos um campo");
    act(() =>
      clicar(m.alvo.querySelector('[data-campo="atividades"] [role="checkbox"]')!)
    );
    await assentar();
    expect(aviso()).toBeNull();
    m.desmontar();
  });
});
