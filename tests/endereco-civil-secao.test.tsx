// @vitest-environment jsdom

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const salvarMock = vi.hoisted(() => vi.fn());
const confirmarMock = vi.hoisted(() => vi.fn());
const refreshMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/actions-cadastro", () => ({
  salvarMeuEnderecoCivil: salvarMock,
  confirmarMeuCadastro: confirmarMock,
}));
vi.mock("@/lib/actions-endereco", () => ({
  buscarCep: vi.fn(async () => ({ kind: "erro" as const })),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn() }),
}));
vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { EnderecoCivilSecao } from "@/components/endereco-civil-secao";
import { assentar, botao, clicar, digitar, esperar, montar } from "./dom";
import type { Endereco } from "@/lib/types";

const BR: Endereco = {
  logradouro: "Rua Vergueiro",
  numero: "1200",
  complemento: null,
  bairro: "Liberdade",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01504001",
};

const EXTERIOR: Endereco = {
  logradouro: "250 Bloor St W",
  numero: null,
  complemento: "Apt 402, M8X 0B2",
  bairro: null,
  cidade: "Toronto, Canadá",
  uf: null,
  cep: null,
  sem_cep_br: true,
};

function campo(raiz: ParentNode, nome: string): HTMLInputElement {
  const el = raiz.querySelector<HTMLInputElement>(`[name="${nome}"]`);
  if (!el) throw new Error(`campo ${nome} não achado`);
  return el;
}

beforeEach(() => {
  salvarMock.mockReset();
  confirmarMock.mockReset();
  refreshMock.mockReset();
  salvarMock.mockResolvedValue({ ok: true, endereco: BR });
  confirmarMock.mockResolvedValue({ ok: true, confirmadoEm: "2026-12-04T12:00:00Z" });
});

describe("EnderecoCivilSecao", () => {
  it("modo adulto mostra endereço BR completo sem RG/CPF no DOM", () => {
    const { alvo, desmontar } = montar(
      <EnderecoCivilSecao endereco={BR} modo="adulto" />
    );

    expect(alvo.querySelector("#endereco")).not.toBeNull();
    expect(alvo.textContent).toContain("Endereço");
    expect(alvo.textContent).toContain("completo");
    expect(alvo.textContent).toContain("Rua Vergueiro 1200");
    expect(alvo.textContent).toContain("CEP 01504-001");
    expect(alvo.textContent).not.toContain("RG");
    expect(alvo.textContent).not.toContain("CPF");
    expect(alvo.querySelector('[name="rg"]')).toBeNull();
    expect(alvo.querySelector('[name="cpf"]')).toBeNull();
    desmontar();
  });

  it("modo jovem mostra copy própria e badge de exterior", () => {
    const { alvo, desmontar } = montar(
      <EnderecoCivilSecao endereco={EXTERIOR} modo="jovem" />
    );

    expect(alvo.textContent).toContain("Seu endereço");
    expect(alvo.textContent).not.toContain("não altera os dados do responsável");
    expect(alvo.textContent).toContain("Exterior");
    expect(alvo.textContent).toContain("Toronto, Canadá");
    expect(alvo.textContent).not.toContain("CEP 01504");
    desmontar();
  });

  it("lápis abre FormSurface e submit via form={formId} chama salvarMeuEnderecoCivil", async () => {
    const { alvo, desmontar } = montar(
      <EnderecoCivilSecao endereco={null} modo="adulto" />
    );

    expect(alvo.textContent).toContain("pendente");
    act(() => clicar(alvo.querySelector('[aria-label="Editar endereço"]')!));
    await esperar();
    const surface = document.body.querySelector(
      '[data-slot="sheet-content"], [data-slot="dialog-content"]'
    );
    expect(surface).not.toBeNull();
    expect(document.body.textContent).toContain("Preencha o endereço brasileiro");
    expect(document.body.querySelector('[name="rg"]')).toBeNull();
    expect(document.body.querySelector('[name="cpf"]')).toBeNull();

    for (const [nome, valor] of [
      ["cep", "01504-001"],
      ["logradouro", "Rua Vergueiro"],
      ["numero", "1200"],
      ["bairro", "Liberdade"],
      ["cidade", "São Paulo"],
      ["uf", "sp"],
    ] as const) {
      act(() => digitar(campo(document.body, nome), valor));
    }
    act(() => clicar(botao(document.body, "Salvar endereço")));
    await assentar();

    expect(salvarMock).toHaveBeenCalledTimes(1);
    const fd = salvarMock.mock.calls[0]?.[0] as FormData;
    expect(fd.get("logradouro")).toBe("Rua Vergueiro");
    expect(fd.get("uf")).toBe("SP");
    expect(fd.get("rg")).toBeNull();
    expect(fd.get("cpf")).toBeNull();
    expect(refreshMock).toHaveBeenCalledTimes(1);
    desmontar();
  });

  it("Cancelar fecha FormSurface e funciona em mobile (Sheet) e desktop (Dialog)", async () => {
    const { alvo, desmontar } = montar(
      <EnderecoCivilSecao endereco={BR} modo="adulto" />
    );

    act(() => clicar(alvo.querySelector('[aria-label="Editar endereço"]')!));
    await esperar();
    expect(
      document.body.querySelector('[data-slot="sheet-content"]')
    ).not.toBeNull();

    act(() => clicar(botao(document.body, "Cancelar")));
    await assentar();
    expect(
      document.body.querySelector('[data-slot="sheet-content"]')
    ).toBeNull();
    desmontar();

    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 768px"),
      media: q,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    try {
      const mDesk = montar(
        <EnderecoCivilSecao endereco={BR} modo="adulto" />
      );
      act(() =>
        clicar(mDesk.alvo.querySelector('[aria-label="Editar endereço"]')!)
      );
      await esperar();
      expect(
        document.body.querySelector('[data-slot="dialog-content"]')
      ).not.toBeNull();

      act(() => clicar(botao(document.body, "Salvar endereço")));
      await assentar();
      expect(salvarMock).toHaveBeenCalledTimes(1);
      mDesk.desmontar();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("faixa de confirmação chama confirmarMeuCadastro", async () => {
    const { alvo, desmontar } = montar(
      <EnderecoCivilSecao endereco={BR} modo="adulto" precisaConfirmar />
    );

    expect(alvo.textContent).toContain("Confirme seus dados");
    act(() => clicar(botao(alvo, "Está tudo certo, confirmar")));
    await assentar();

    expect(confirmarMock).toHaveBeenCalledTimes(1);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    desmontar();
  });
});
