// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { CenaCapaCapitulo } from "@/components/retrospectiva/cenas-agregadas";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { montar } from "./dom";

type Capa = Extract<TelaAgregada, { tipo: "capa_capitulo" }>;

function capa(extra: Partial<Capa>): Capa {
  return {
    id: "capa-1",
    etapa: "intervalo",
    indiceCapitulo: 0,
    trilha: "dpp",
    papel: "jovem",
    tituloAcessivel: "Primeiro dia",
    chavesOrigem: [],
    tipo: "capa_capitulo",
    ehVirada: false,
    numeroCapitulo: 1,
    totalCapitulos: 1,
    capa: {} as Capa["capa"],
    conector: null,
    copies: [],
    inicioTurma: null,
    primeiroTema: "Primeiros planos e expectativas",
    primeiraData: "2026-02-12",
    nomeLeitor: "Bia",
    ...extra,
  };
}

let montada: ReturnType<typeof montar> | null = null;
afterEach(() => {
  montada?.desmontar();
  montada = null;
});

function texto() {
  return montada!.alvo.textContent ?? "";
}

describe("capa do primeiro dia", () => {
  it("com a turma, mostra o dia final, o tema e a data acessível", () => {
    montada = montar(
      <CenaCapaCapitulo tela={capa({ inicioTurma: "2026-02-02" })} parado />,
    );
    expect(texto()).toContain("12");
    expect(texto()).toContain("de fevereiro");
    expect(texto()).toContain("Primeiros planos e expectativas");
    expect(montada.alvo.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-02-12",
    );
    expect(texto()).toContain("A primeira conversa de vocês foi em");
    // Sem movimento a folhinha não rola: a data da turma vira uma linha.
    expect(texto()).toContain("A turma começou em 2 de fevereiro.");
  });

  it("sem movimento e sem turma, não inventa a linha da turma", () => {
    montada = montar(<CenaCapaCapitulo tela={capa({})} parado />);
    expect(texto()).not.toContain("A turma começou em");
  });

  it("sem a turma, vai direto ao dia do primeiro encontro", () => {
    montada = montar(<CenaCapaCapitulo tela={capa({})} parado />);
    expect(texto()).toContain("12");
    expect(texto()).toContain("Primeiros planos e expectativas");
    expect(texto()).not.toContain("Sua turma começou");
  });

  it("na trilha especialista, fala de sessão", () => {
    montada = montar(
      <CenaCapaCapitulo
        tela={capa({ trilha: "especialista", inicioTurma: "2026-02-02" })}
        parado
      />,
    );
    expect(texto()).toContain("A primeira sessão foi em");
  });

  it("não repete o tema na lembrança e mantém a afirmação do roteiro", () => {
    montada = montar(
      <CenaCapaCapitulo
        tela={capa({
          conector: { texto: "Tudo começou aqui.", bibliotecaId: "x:roteiro-estreia:1" } as Capa["conector"],
        })}
        parado
      />,
    );
    expect(texto()).toContain("Tudo começou aqui.");
    expect(texto().split("Primeiros planos e expectativas")).toHaveLength(2);
    expect(texto()).not.toContain("O primeiro assunto foi");
  });

  it("fecha com a distância até a primeira conversa, no lugar da fala dos registros", () => {
    montada = montar(
      <CenaCapaCapitulo
        tela={capa({
          papel: "mentor",
          inicioTurma: "2026-02-11",
          conector: {
            texto: "Você anotou o que ouviu. Resumi os momentos que mais marcaram.",
            bibliotecaId: "x:roteiro-registro:1",
          } as Capa["conector"],
        })}
        parado
      />,
    );
    expect(texto()).toContain("Que rápido! Vocês começaram um dia depois do início da turma.");
    expect(texto()).not.toContain("anotou o que ouviu");
  });

  it("no mesmo dia da turma, ainda mostra a turma e a conversa", () => {
    montada = montar(
      <CenaCapaCapitulo tela={capa({ inicioTurma: "2026-02-12" })} parado />,
    );
    expect(texto()).toContain("A primeira conversa de vocês foi em");
    expect(texto()).toContain("mesmo dia da turma");
  });

  it("conversa antes da turma abrir: mostra a turma e diz que começaram antes", () => {
    montada = montar(
      <CenaCapaCapitulo tela={capa({ inicioTurma: "2026-02-17" })} parado />,
    );
    expect(texto()).toContain("A turma começou em 17 de fevereiro.");
    expect(texto()).toContain("A primeira conversa de vocês foi em");
    expect(texto()).toContain("antes mesmo da turma");
  });

  it("o círculo do dia fica fora da janela que recorta a rolagem", () => {
    montada = montar(
      <CenaCapaCapitulo tela={capa({ inicioTurma: "2026-02-02" })} parado />,
    );
    const circulo = montada.alvo.querySelector("svg");
    expect(circulo).toBeTruthy();
    // A janela tem overflow hidden: o círculo não pode morar dentro dela.
    const janela = Array.from(montada.alvo.querySelectorAll("div")).find((d) =>
      d.className.includes("janelaDia"),
    );
    expect(janela?.querySelector("svg")).toBeFalsy();
  });

  it("a capa de virada não tem animação de turma", () => {
    montada = montar(
      <CenaCapaCapitulo
        tela={capa({
          ehVirada: true,
          primeiraData: null,
          primeiroTema: null,
          inicioTurma: null,
          conector: { texto: "Um novo capítulo.", bibliotecaId: "x:roteiro-virada:1" } as Capa["conector"],
        })}
        parado
      />,
    );
    expect(texto()).not.toContain("Sua turma começou");
    expect(montada.alvo.querySelector("time")).toBeNull();
    expect(texto()).toContain("Um novo capítulo.");
  });
});
