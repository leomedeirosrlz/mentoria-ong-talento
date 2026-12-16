import { describe, expect, it } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import {
  agruparCenasEmTelas,
  perguntaDaTela,
} from "@/lib/retrospectiva-agregada-telas";
import { historiasPessoais } from "@/lib/retrospectiva-individual";

describe("A retrospectiva de uma pessoa", () => {
  for (const papel of ["jovem", "mentor"] as const) {
    it(
      "soma as etapas sem repetir contadores ou perder temas de " + papel,
      () => {
        const original = agruparCenasEmTelas(
          obterCenasAgregadasDemo(`agregado-${papel}`),
        );
        const antes = structuredClone(original);
        const telas = historiasPessoais(original);
        expect(original).toEqual(antes);
        const numeros = telas.filter((t) => t.tipo === "numeros_trilha");
        expect(
          numeros
            .filter((t) => t.destaque === "total")
            .map((t) => t.numeros?.realizados),
        ).toEqual([papel === "jovem" ? 14 : 18, 4]);
        // Spec 034: os assuntos das duas duplas de mentoria viram uma lista
        // só, que substitui os ingressos de temas; as horas, uma soma só.
        expect(numeros.some((t) => t.destaque === "assuntos")).toBe(false);
        const assuntos = telas.filter((t) => t.tipo === "assuntos");
        expect(assuntos).toHaveLength(1);
        const lista = assuntos[0]?.tipo === "assuntos" ? assuntos[0].lista : [];
        expect(lista[0]).toMatchObject({
          id: "carreira",
          encontros: papel === "jovem" ? 9 : 11,
        });
        const horas = telas.filter((t) => t.tipo === "horas");
        expect(horas).toMatchObject([
          {
            minutos: papel === "jovem" ? 1160 : 1380,
            escopo: "programa",
          },
        ]);
        // O apelido é de uma dupla: o mentor com duas duplas não recebe.
        expect(telas.filter((t) => t.tipo === "persona")).toHaveLength(
          papel === "jovem" ? 1 : 0,
        );
        // Só a pergunta do apelido nomeia a dupla.
        expect(
          telas
            .filter((t) => t.tipo !== "persona")
            .flatMap(perguntaDaTela)
            .join(" "),
        ).not.toMatch(/vocês|dupla|capítulo/i);
        expect(new Set(telas.map((t) => t.id)).size).toBe(telas.length);
        expect(telas.at(-1)?.tipo).toBe("card");
      },
    );
    it("preserva a versão breve de " + papel, () => {
      const telas = historiasPessoais(
        agruparCenasEmTelas(obterCenasAgregadasDemo(`breve-${papel}`)),
      );
      expect(telas.map((t) => t.tipo)).toEqual([
        "abertura",
        "capa_capitulo",
        "numeros_trilha",
        "horas",
        "fecho_capitulo",
        "card",
      ]);
    });
  }

  it("soma combinados e conta avaliações sem tirar a média de percentuais de bases diferentes", () => {
    const original = agruparCenasEmTelas(
      obterCenasAgregadasDemo("agregado-jovem"),
    );
    const notas = original.find((t) => t.tipo === "sentimentos")!;
    const pilha = original.find((t) => t.tipo === "combinados")!;
    const telas = historiasPessoais([
      notas,
      pilha,
      {
        ...notas,
        id: "mais",
        sentimentos: { ...notas.sentimentos!, n: 3, pctAvanceiSim: 30 },
      },
      { ...pilha, id: "outra" },
    ]);
    expect(telas).toHaveLength(2);
    expect(telas[0]).toMatchObject({
      tipo: "sentimentos",
      totalAvaliacoes: 10,
      sentimentos: null,
    });
    expect(telas[1]).toMatchObject({
      tipo: "combinados",
      combinados: { feitos: 6, total: 8 },
    });
  });
});

describe("revisão: primeiro dia e ordem dos assuntos", () => {
  it("data e tema do primeiro dia vêm do mesmo encontro do capítulo", async () => {
    const { primeiroDiaDoCapitulo } = await import("@/lib/retrospectiva-agregada-telas");
    const encontros = [
      { numero: 2, data: "2026-03-24", tema: "Currículo" },
      { numero: 1, data: "2026-03-10T13:00:00-03:00", tema: " Planos e expectativas " },
    ];
    // A sessão especialista de 05/03 é o dia mais cedo da edição, mas não é deste capítulo.
    expect(primeiroDiaDoCapitulo("2026-03-05", encontros, "2026-03-01")).toEqual({
      primeiraData: "2026-03-10",
      primeiroTema: "Planos e expectativas",
      inicioTurma: "2026-03-01",
    });
    // Período parcial: a edição não sabe o primeiro dia, mas o capítulo sabe.
    expect(primeiroDiaDoCapitulo(null, encontros, "2026-03-01")).toEqual({
      primeiraData: "2026-03-10",
      primeiroTema: "Planos e expectativas",
      inicioTurma: "2026-03-01",
    });
    // ...desde que o encontro de número mais baixo tenha data.
    expect(
      primeiroDiaDoCapitulo(
        null,
        [{ numero: 1, data: null, tema: "X" }, { numero: 3, data: "2026-04-01", tema: "Y" }],
        "2026-03-01",
      ),
    ).toEqual({ primeiraData: null, primeiroTema: null, inicioTurma: null });
    // Virada de capítulo não tem primeiro dia.
    expect(primeiroDiaDoCapitulo("2026-03-05", encontros, "2026-03-01", true)).toEqual({
      primeiraData: null,
      primeiroTema: null,
      inicioTurma: null,
    });
    // Sem data no capítulo, a tela usa a da edição e não arrisca um tema.
    expect(
      primeiroDiaDoCapitulo("2026-03-05", [{ numero: 1, data: null, tema: "X" }], null),
    ).toEqual({ primeiraData: "2026-03-05", primeiroTema: null, inicioTurma: null });
  });

  it("assuntos e apelido seguem as contagens mesmo quando só a segunda dupla tem assuntos", () => {
    const telas = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-jovem"));
    // Leva os assuntos e o apelido para o fim do segundo capítulo, depois dos combinados.
    const moveis = telas.filter((t) => t.tipo === "assuntos" || t.tipo === "persona");
    const resto = telas.filter((t) => t.tipo !== "assuntos" && t.tipo !== "persona");
    const card = resto.pop()!;
    const embaralhadas = [...resto, ...moveis, card];
    const ordem = historiasPessoais(embaralhadas).map((t) => t.tipo);
    const horas = ordem.indexOf("horas");
    expect(ordem.slice(horas, horas + 3)).toEqual(["horas", "assuntos", "persona"]);
  });
});
