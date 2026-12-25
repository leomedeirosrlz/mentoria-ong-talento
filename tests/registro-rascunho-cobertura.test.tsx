// @vitest-environment jsdom

// Os encontros marcados como feitos na mesma conversa fazem parte do rascunho:
// fechar e reabrir o registro não pode desmarcá-los.

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/lib/actions", () => ({ salvarRegistro: vi.fn() }));
vi.mock("@/lib/tentativa-registro", () => ({
  iniciarTentativa: vi.fn(async () => null),
  atualizarTentativa: vi.fn(),
  concluirTentativa: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

import { RegistroForm } from "@/components/registro-form";
import { assentar, botao, clicar, esperar, montar } from "./dom";

const CHAVE = "registro-draft-e-3";

const form = () => (
  <RegistroForm
    encontroId="e-3"
    duplaId="d-1"
    evento={null}
    trilha="dpp"
    cobertura={[{ numero: 5, titulo: "Acompanhamento" }]}
    sessaoGrupo={[{ numero: 4, titulo: "Fechamento" }]}
  />
);

/** A caixa do encontro 5 — a do grupo (4º) vem travada antes dela. */
const caixaDo5 = () =>
  [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')].find((c) =>
    c.closest("label")?.textContent?.includes("5º encontro")
  )!;
const marcada = () => caixaDo5().getAttribute("aria-checked") === "true";

async function abrir() {
  const montado = montar(form());
  await assentar();
  await esperar();
  return montado;
}

afterEach(() => localStorage.clear());

describe("rascunho dos encontros cobertos", () => {
  it("volta marcado depois de fechar e reabrir", async () => {
    const primeira = await abrir();
    act(() => clicar(caixaDo5()));
    await assentar();
    primeira.desmontar();
    expect(JSON.parse(localStorage.getItem(CHAVE)!).cobertos).toEqual([5]);

    const segunda = await abrir();
    expect(marcada()).toBe(true);
    segunda.desmontar();
  });

  it("rascunho antigo, sem o campo, abre normal", async () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({ savedAt: new Date().toISOString(), reflexoes: "antigo" })
    );
    const tela = await abrir();
    expect(document.querySelector<HTMLTextAreaElement>("#reflexoes")!.value).toBe(
      "antigo"
    );
    expect(marcada()).toBe(false);
    tela.desmontar();
  });

  it("descartar desmarca o que o mentor somou e mantém o grupo da sessão", async () => {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({ savedAt: new Date().toISOString(), cobertos: [5] })
    );
    const tela = await abrir();
    expect(marcada()).toBe(true);
    act(() => clicar(botao(tela.alvo, "Descartar rascunho")));
    await assentar();
    expect(marcada()).toBe(false);
    expect(
      tela.alvo.querySelector('input[type="hidden"][name="cobriu_numero"]')
    ).not.toBeNull();
    tela.desmontar();
  });
});
