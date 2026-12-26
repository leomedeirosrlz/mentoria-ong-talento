// @vitest-environment jsdom

// Páginas abertas por link: quem responde não perde o que escreveu e o erro
// aparece no campo certo.

import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const enviarTerceiro = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/lib/actions-terceiros", () => ({
  submeterRespostaTerceiro: enviarTerceiro,
}));
vi.mock("@/lib/forms/actions", () => ({
  submeterRespostaFormulario: vi.fn(async () => ({ ok: true })),
  subirAnexoFormulario: vi.fn(),
}));

import { TerceiroPublico } from "@/app/t/[token]/terceiro-publico";
import { FormularioPublico } from "@/app/f/[token]/formulario-publico";
import { digitar, montar, submeter } from "./dom";

const assentar = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });

describe("/t: erro no campo", () => {
  it("marca e foca a pergunta que ficou vazia, sem enviar", () => {
    localStorage.clear();
    const { alvo, desmontar } = montar(
      <TerceiroPublico token="tok" convidadoNome="Ana" jovemNome="Bia" />
    );
    const [fortes, melhorar] = alvo.querySelectorAll("textarea");
    act(() => digitar(fortes, "Persistente"));
    act(() => submeter(alvo.querySelector("form")!));
    expect(melhorar.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(melhorar);
    expect(fortes.getAttribute("aria-invalid")).toBeNull();
    expect(enviarTerceiro).not.toHaveBeenCalled();
    desmontar();
  });
});

describe("/f: rascunho", () => {
  const campos = [
    {
      id: "c_1",
      tipo: "select" as const,
      label: "Como soube?",
      obrigatorio: true,
      opcoes: ["Amigo"],
      permite_outro: true,
    },
  ];
  const tela = () =>
    montar(
      <FormularioPublico
        token="tok"
        titulo="Pesquisa"
        descricao={null}
        campos={campos}
        destinatario={null}
      />
    );

  it("o texto do 'Outro' volta junto com a escolha", async () => {
    localStorage.setItem(
      "rascunho:/f/tok",
      JSON.stringify({ c_1: "Outro", c_1__outro: "Pela escola" })
    );
    const { alvo, desmontar } = tela();
    await assentar();
    expect(alvo.querySelector("select")!.value).toBe("Outro");
    expect(
      alvo.querySelector<HTMLInputElement>('input[name="c_1__outro"]')!.value
    ).toBe("Pela escola");
    desmontar();
  });

  it("e-mail pela metade não some ao reabrir o link", async () => {
    localStorage.clear();
    const email = [
      {
        id: "c_2",
        tipo: "texto" as const,
        formato: "email" as const,
        label: "Seu e-mail",
        obrigatorio: true,
      },
    ];
    const abrir = () =>
      montar(
        <FormularioPublico
          token="tok"
          titulo="Pesquisa"
          descricao={null}
          campos={email}
          destinatario={null}
        />
      );
    let m = abrir();
    await assentar();
    act(() => digitar(m.alvo.querySelector('input[name="c_2"]')!, "maria@"));
    m.desmontar();
    m = abrir();
    await assentar();
    expect(
      m.alvo.querySelector<HTMLInputElement>('input[name="c_2"]')!.value
    ).toBe("maria@");
    m.desmontar();
  });
});
