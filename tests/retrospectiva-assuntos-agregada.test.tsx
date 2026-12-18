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
import { periodoDosEncontros } from "@/components/retrospectiva/explorar-assuntos";
import { CenaAssuntos } from "@/components/retrospectiva/cenas-conversas";
import type { EncontroStory } from "@/lib/retrospectiva-stories";
import { historiasPessoais } from "@/lib/retrospectiva-individual";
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

  it("o mentor vê a manchete, o mapa por dupla com o período e cada assunto na sua cor", () => {
    const tela = historiasPessoais(telas("agregado-mentor")).find(
      (t): t is TelaAssuntos => t.tipo === "assuntos",
    )!;
    const { alvo, desmontar } = montar(<CenaAssuntosAgregada tela={tela} parado />);
    expect(alvo.textContent).toContain("Os assuntos das suas mentorias");
    expect(alvo.textContent).toContain("Carreira esteve em 11 dos 18 encontros.");
    const mapa = alvo.querySelector("[data-mapa]")!;
    expect(mapa.getAttribute("role")).toBe("img");
    expect(mapa.getAttribute("aria-label")).toContain("18 encontros");
    // Duas duplas, dois blocos, cada um com o seu período.
    expect(mapa.textContent).toBe("fev a ago de 2026set a nov de 2026");
    // O encontro de 3 de março tocou dois assuntos: são 19 pastilhas para 18 encontros.
    expect(mapa.querySelectorAll("i")).toHaveLength(19);
    expect(alvo.querySelectorAll('[data-assunto] [aria-hidden]').length).toBeGreaterThan(0);

    act(() => clicar(alvo.querySelector<HTMLButtonElement>('[data-assunto="estudos"]')!));
    expect(alvo.textContent).toContain("2 encontros de 18");
    const acesas = alvo.querySelectorAll("[data-mapa] i[data-acesa]");
    expect(acesas).toHaveLength(2);
    desmontar();
  });

  it("mostra 2 dos 12 encontros (não 'todos') e o mapa com os 12 encontros", () => {
    const base = telaGrande();
    const encontros = base.encontros.map((e) => ({ ...e, chave: `0:${e.numero}` }));
    const tela: TelaAssuntos = {
      ...base,
      encontros,
      lista: [
        {
          id: "carreira",
          tema: "Carreira",
          encontros: 2,
          chaves: ["0:4", "0:6"],
        },
      ],
    };
    const { alvo, desmontar } = montar(<CenaAssuntosAgregada tela={tela} parado />);
    expect(alvo.textContent).toContain("Carreira esteve em 2 dos 12 encontros.");
    expect(alvo.textContent).not.toContain("todos os 12");
    const mapa = alvo.querySelector("[data-mapa]")!;
    expect(mapa.querySelectorAll("i")).toHaveLength(12);
    expect(mapa.querySelectorAll("i:not([data-sem-assunto])")).toHaveLength(2);
    desmontar();
  });

  it("a história individual usa os 12 encontros realizados e só marca os 2 citados", () => {
    const encontros: EncontroStory[] = Array.from({ length: 12 }, (_, i) => ({
      numero: i + 1,
      dataIso: `2026-${String(Math.floor(i / 3) + 2).padStart(2, "0")}-${String((i % 3) * 9 + 3).padStart(2, "0")}`,
      dataCurta: `dia ${i + 1}`,
      mesAno: "2026",
      tema: `Conversa ${i + 1}`,
    }));
    const { alvo, desmontar } = montar(
      <CenaAssuntos
        parado
        conversas={{
          assuntos: [
            { id: "carreira", tema: "Carreira", encontros: 2, numeros: [4, 6] },
          ],
          persona: null,
        }}
        encontros={encontros}
      />,
    );
    expect(alvo.textContent).toContain("Carreira esteve em 2 dos 12 encontros.");
    expect(alvo.textContent).not.toContain("todos os 12");
    const mapa = alvo.querySelector("[data-mapa]")!;
    expect(mapa.querySelectorAll("i")).toHaveLength(12);
    expect(mapa.querySelectorAll("i:not([data-sem-assunto])")).toHaveLength(2);
    desmontar();
  });

  it("o período junta mês e ano sem repetir o que é igual", () => {
    expect(periodoDosEncontros(["2026-07-14", "2026-03-03"])).toBe("mar a jul de 2026");
    expect(periodoDosEncontros(["2026-11-06", "2027-02-01"])).toBe("nov de 2026 a fev de 2027");
    expect(periodoDosEncontros(["2026-03-03", "2026-03-17"])).toBe("mar de 2026");
    expect(periodoDosEncontros([])).toBeNull();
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
