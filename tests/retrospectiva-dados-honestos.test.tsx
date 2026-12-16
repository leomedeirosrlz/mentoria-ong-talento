// @vitest-environment jsdom
// O que a história mostra tem de estar nos dados: sem "meta em andamento"
// no lugar de título, sem Roda vazia, sem título do cronograma como assunto.
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { CenaPlanoMetas } from "@/components/retrospectiva/cenas-agregadas";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import {
  agruparCenasEmTelas,
  conclusaoDaTela,
  perguntaDaTela,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { ehTituloDoCronograma, titulosDeEncontro } from "@/lib/retrospectiva";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import { montar } from "./dom";

type Plano = Extract<TelaAgregada, { tipo: "plano" }>;

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  desmontar = undefined;
});

function plano(
  atingidas: number,
  total: number,
  lista: string[],
  andamento?: string[],
): Plano {
  return {
    id: "plano",
    tipo: "plano",
    etapa: "plano",
    indiceCapitulo: 0,
    trilha: "dpp",
    papel: "mentor",
    tituloAcessivel: "Metas do plano",
    chavesOrigem: [],
    emAndamento: false,
    plano: { tipo: "plano", atingidas, total, lista: lista.map((titulo) => ({ titulo })), andamento } as Plano["plano"],
  };
}

describe("metas do plano", () => {
  it("sem meta alcançada, não inventa título nem estrela clicável", () => {
    const m = montar(<CenaPlanoMetas tela={plano(0, 3, [])} parado />);
    desmontar = m.desmontar;
    const texto = m.alvo.textContent ?? "";
    expect(texto).not.toContain("Meta em andamento");
    expect(texto).toContain("Nenhuma concluída");
    expect(m.alvo.querySelectorAll("button")).toHaveLength(0);
  });

  it("só a estrela alcançada é botão, e mostra o título de verdade", () => {
    const m = montar(<CenaPlanoMetas tela={plano(1, 3, ["Terminar o currículo"])} parado />);
    desmontar = m.desmontar;
    const botoes = m.alvo.querySelectorAll("button");
    expect(botoes).toHaveLength(1);
    expect(botoes[0].getAttribute("aria-label")).toBe("Alcançada: Terminar o currículo");
    expect(m.alvo.textContent).toContain("Terminar o currículo");
    expect(m.alvo.textContent).not.toContain("Meta em andamento");
  });

  it("meta em andamento com título também vira estrela clicável, dita como em andamento", () => {
    const m = montar(
      <CenaPlanoMetas
        tela={plano(1, 3, ["Terminar o currículo"], ["Conseguir o estágio"])}
        parado
      />,
    );
    desmontar = m.desmontar;
    const botoes = [...m.alvo.querySelectorAll("button")];
    expect(botoes.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Alcançada: Terminar o currículo",
      "Em andamento: Conseguir o estágio",
    ]);
    act(() => botoes[1].click());
    expect(m.alvo.textContent).toContain("Em andamento: Conseguir o estágio");
  });

  it("plano com 10 metas, o teto do PDM, ainda mostra uma estrela por meta", () => {
    const m = montar(
      <CenaPlanoMetas
        tela={plano(
          3,
          10,
          ["A", "B", "C"],
          ["D", "E", "F", "G", "H", "I", "J"],
        )}
        parado
      />,
    );
    desmontar = m.desmontar;
    expect(m.alvo.querySelectorAll("button")).toHaveLength(10);
  });

  it("sem alcance, mas com título em andamento, mostra o título e não o genérico", () => {
    const m = montar(<CenaPlanoMetas tela={plano(0, 2, [], ["Aprender inglês"])} parado />);
    desmontar = m.desmontar;
    expect(m.alvo.textContent).toContain("Em andamento: Aprender inglês");
    expect(m.alvo.textContent).not.toContain("Meta em andamento");
    expect(m.alvo.querySelectorAll("button")).toHaveLength(1);
  });
});

describe("Roda da Vida", () => {
  it("só com a roda inicial, a tela não entra na história", () => {
    const cenas = obterCenasAgregadasDemo("agregado-jovem").map((c): CenaSpec =>
      c.tipo === "momento" && c.momento.tipo === "roda"
        ? { ...c, momento: { ...c.momento, formal: null, deltas: [] } }
        : c,
    );
    const telas = agruparCenasEmTelas(cenas);
    expect(telas.some((t) => t.tipo === "roda")).toBe(false);
    // A chave de origem segue registrada em alguma tela.
    const chaves = telas.flatMap((t) => t.chavesOrigem);
    for (const c of cenas)
      if (c.tipo === "momento" && c.momento.tipo === "roda") expect(chaves).toContain(c.chave);
  });
});

describe("Roda da Vida com fala do roteiro", () => {
  it("a fala sobre a roda sozinha não segura uma tela vazia", () => {
    const cenas = obterCenasAgregadasDemo("agregado-jovem").map((c): CenaSpec =>
      c.tipo === "momento" && c.momento.tipo === "roda"
        ? { ...c, momento: { ...c.momento, formal: null, deltas: [] } }
        : c,
    );
    const roda = cenas.find((c) => c.tipo === "momento" && c.momento.tipo === "roda")!;
    const comFala: CenaSpec[] = [
      ...cenas,
      {
        tipo: "copy",
        chave: "copy:roda-sozinha",
        cenaId: "roda",
        texto: "Sua roda mostrou onde você estava.",
        fatoOrigem: "roda:inicial",
        indiceCapitulo: roda.indiceCapitulo ?? 0,
      },
    ];
    const telas = agruparCenasEmTelas(comFala);
    expect(telas.some((t) => t.tipo === "roda")).toBe(false);
  });
});

describe("assuntos do mentor", () => {
  it("o título do encontro no cronograma não conta como assunto", () => {
    const titulos = titulosDeEncontro([
      { tipo: "encontro", titulo: "Encontro de boas-vindas" },
      { tipo: "encontro", titulo: "Planejamento de carreira" },
      { tipo: "etapa_preparacao", titulo: "Currículo" },
    ]);
    expect(ehTituloDoCronograma("encontro de boas vindas", titulos)).toBe(true);
    expect(ehTituloDoCronograma(" Planejamento de Carreira. ", titulos)).toBe(true);
    expect(ehTituloDoCronograma("Encontro 3", titulos)).toBe(true);
    expect(ehTituloDoCronograma("Currículo", titulos)).toBe(false);
    expect(ehTituloDoCronograma("Entrevista no banco", titulos)).toBe(false);
    expect(ehTituloDoCronograma(null, titulos)).toBe(false);
  });
});

describe("perguntas e conclusões", () => {
  it("o segundo card chama só pelo primeiro nome", () => {
    const capa = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-jovem")).find(
      (t): t is Extract<TelaAgregada, { tipo: "capa_capitulo" }> =>
        t.tipo === "capa_capitulo" && Boolean(t.primeiraData),
    );
    if (!capa) throw new Error("Falta a capa com o primeiro dia");
    const [linha] = perguntaDaTela({ ...capa, nomeLeitor: "Beatriz Souza Lima" });
    expect(linha).toBe("Beatriz, lembra do seu");
  });

  it("toda tela de contagem fecha com uma frase, e a do mentor fala da nota", () => {
    for (const modo of ["agregado-jovem", "agregado-mentor"] as const) {
      const telas = agruparCenasEmTelas(obterCenasAgregadasDemo(modo));
      const trilha = telas.find((t) => t.tipo === "numeros_trilha" && t.destaque !== "assuntos" && t.trilha === "dpp");
      if (trilha) expect(conclusaoDaTela(trilha)).toBeTruthy();
    }
    const nota = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-mentor")).find(
      (t) => t.tipo === "sentimentos",
    );
    if (nota?.tipo === "sentimentos" && nota.sentimentos?.media != null)
      expect(conclusaoDaTela(nota)).toBeTruthy();
  });
});
