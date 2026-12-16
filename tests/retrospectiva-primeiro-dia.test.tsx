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
