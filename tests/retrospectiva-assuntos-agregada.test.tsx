// @vitest-environment jsdom

import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  agruparCenasEmTelas,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import {
  CenaAssuntosAgregada,
  CenaPersonaAgregada,
} from "@/components/retrospectiva/cena-assuntos-agregada";
import { ModoLinearAgregado } from "@/components/retrospectiva/modo-linear-agregado";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import { clicar, montar } from "./dom";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

type TelaAssuntos = Extract<TelaAgregada, { tipo: "assuntos" }>;
type TelaPersona = Extract<TelaAgregada, { tipo: "persona" }>;

function telas(modo: "agregado-jovem" | "agregado-mentor") {
  return agruparCenasEmTelas(obterCenasAgregadasDemo(modo));
}
const assuntosDaJovem = () =>
  telas("agregado-jovem").find((t): t is TelaAssuntos => t.tipo === "assuntos")!;
const personaDaJovem = () =>
  telas("agregado-jovem").find((t): t is TelaPersona => t.tipo === "persona")!;

// Lista da demo individual (4 assuntos, carreira com 9) montada no formato agregado.
function telaGrande(): TelaAssuntos {
  const base = assuntosDaJovem();
  const encontros = Array.from({ length: 12 }, (_, i) => ({
    chave: `0:${i + 1}`,
    numero: i + 1,
    data: `2026-${String(Math.floor(i / 3) + 2).padStart(2, "0")}-${String((i % 3) * 9 + 3).padStart(2, "0")}`,
    tema: `Conversa ${i + 1}`,
  }));
  const chaves = (de: number, ate: number) => encontros.slice(de, ate).map((e) => e.chave);
  return {
    ...base,
    encontros,
    lista: [
      { id: "carreira", tema: "Carreira", encontros: 9, chaves: chaves(0, 9) },
      { id: "pessoal", tema: "Desenvolvimento pessoal", encontros: 2, chaves: chaves(9, 11) },
      { id: "estudos", tema: "Estudos", encontros: 1, chaves: chaves(11, 12) },
      { id: "projetos", tema: "Projetos e prática", encontros: 1, chaves: chaves(2, 3) },
    ],
  };
}

describe("CenaAssuntosAgregada", () => {
  it("parado lista os assuntos com as contagens", () => {
    const tela = telaGrande();
    const { alvo, desmontar } = montar(<CenaAssuntosAgregada tela={tela} parado />);
    expect(alvo.querySelectorAll("[data-assunto]")).toHaveLength(4);
    expect(alvo.querySelector('[data-assunto="carreira"]')?.textContent).toContain("9 encontros");
    expect(alvo.textContent).toContain("Escolha um tema pra rever os encontros.");
    desmontar();
  });

  it("as telas da demo do jovem e do mentor renderizam a lista sem introdução", () => {
    for (const modo of ["agregado-jovem", "agregado-mentor"] as const) {
      const tela = telas(modo).find((t): t is TelaAssuntos => t.tipo === "assuntos")!;
      const { alvo, desmontar } = montar(<CenaAssuntosAgregada tela={tela} parado />);
      expect(alvo.querySelectorAll("[data-assunto]")).toHaveLength(tela.lista.length);
      expect(alvo.querySelector("[data-preludio]")).toBeNull();
      desmontar();
    }
  });

  it("abrir um assunto mostra só os encontros dele, por data e tema, e voltar devolve o foco", () => {
    const { alvo, desmontar } = montar(<CenaAssuntosAgregada tela={telaGrande()} parado />);
    const botao = alvo.querySelector<HTMLButtonElement>('[data-assunto="carreira"]')!;
    act(() => clicar(botao));
    const lista = alvo.querySelector("ol[aria-label='Encontros sobre Carreira']");
    expect(lista).not.toBeNull();
    expect(lista!.querySelectorAll("li")).toHaveLength(9);
    expect(lista!.textContent).toContain("3 de fevereiro");
    expect(lista!.textContent).toContain("Conversa 1");
    expect(lista!.textContent).not.toContain("Conversa 10");
    expect(lista!.textContent).not.toMatch(/Encontro \d/);
    expect(document.activeElement?.textContent).toContain("Voltar aos temas");

    const voltar = [...alvo.querySelectorAll("button")].find((b) => b.textContent?.includes("Voltar"))!;
    act(() => clicar(voltar));
    expect(alvo.querySelector("ol[aria-label^='Encontros sobre']")).toBeNull();
    expect(document.activeElement).toBe(alvo.querySelector('[data-assunto="carreira"]'));
    desmontar();
  });
});

describe("CenaPersonaAgregada", () => {
  it("mostra o apelido e a frase", () => {
    const tela = personaDaJovem();
    const { alvo, desmontar } = montar(<CenaPersonaAgregada tela={tela} parado />);
    expect(alvo.textContent).toContain("O apelido de vocês");
    expect(alvo.textContent).toContain(tela.persona.nome);
    expect(alvo.textContent).toContain(tela.persona.frase);
    desmontar();
  });
});

describe("ModoLinearAgregado", () => {
  it("traz horas, assuntos e apelido em texto", () => {
    const { alvo, desmontar } = montar(
      <ModoLinearAgregado cenas={obterCenasAgregadasDemo("agregado-jovem")} sairPara="/" />,
    );
    const texto = alvo.textContent ?? "";
    expect(texto).toContain("em dupla");
    expect(texto).toContain("Os assuntos das conversas");
    expect(texto).toContain("Carreira5 encontros");
    expect(texto).toContain("Abre-caminhos");
    desmontar();
  });
});
