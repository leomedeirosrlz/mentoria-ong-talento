import { describe, expect, it } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import {
  agruparCenasEmTelas,
  perguntaDaTela,
  duracaoDaTelaAgregada,
  tempoDaPergunta,
} from "@/lib/retrospectiva-agregada-telas";
import {
  MAX_ANOTACOES_REGISTROS,
  curarRegistros,
  dividirTexto,
  paginarTelas,
} from "@/lib/retrospectiva-paginas";
import { lerRoteiroSalvo } from "@/lib/retrospectiva-roteiro";

describe("Histórias em duas batidas", () => {
  for (const modo of [
    "breve-mentor",
    "breve-jovem",
    "agregado-mentor",
    "agregado-jovem",
  ] as const) {
    it(
      modo + " tem pergunta e tempo para a resposta sem duplicar totais",
      () => {
        const originais = agruparCenasEmTelas(obterCenasAgregadasDemo(modo));
        const telas = paginarTelas(originais);
        const numeros = telas.filter((t) => t.tipo === "numeros_trilha");
        expect(new Set(telas.map((t) => t.id)).size).toBe(telas.length);
        for (const tela of telas) {
          expect(perguntaDaTela(tela).join(" ")).toMatch(/\?$/);
          expect(
            duracaoDaTelaAgregada(tela) - tempoDaPergunta(tela),
          ).toBeGreaterThanOrEqual(3000);
        }
        for (const t of originais) {
          if (t.tipo !== "numeros_trilha") continue;
          const paginas = numeros.filter(
            (p) => p.indiceCapitulo === t.indiceCapitulo,
          );
          expect(paginas.filter((p) => p.numeros)).toHaveLength(1);
          expect(
            paginas.every((p) => (p.trilhaMomento?.encontros.length ?? 0) <= 4),
          ).toBe(true);
          expect(paginas.flatMap((p) => p.trilhaMomento?.encontros)).toEqual(
            t.trilhaMomento?.encontros,
          );
        }
        expect(JSON.stringify(telas)).not.toMatch(
          /terça-feira|toda semana|a cada (14 dias|duas semanas)/i,
        );
      },
    );
  }
  it("preserva o texto integral entre páginas de uma nota longa", () => {
    const texto = "Testei uma ideia e escrevi o que aconteceu. "
      .repeat(12)
      .trim();
    const partes = dividirTexto(texto, 78);
    expect(partes.join(" ")).toBe(texto);
    expect(partes.every((p) => p.length <= 78)).toBe(true);
  });
  it("uma montagem antiga com datas regulares não prescreve um dia", () => {
    const sequencia = obterCenasAgregadasDemo("breve-mentor");
    for (const c of sequencia) {
      if (c.tipo !== "conector") continue;
      if (c.juncao === "abertura") {
        c.bibliotecaId = "biblioteca:mentor:roteiro-quinzenal:1";
        c.texto = "A cada duas semanas, você abriu espaço.";
      } else if (c.juncao === "fecho")
        c.texto = "4 horas de conversa. Lembra daquela terça?";
    }
    const leitura = JSON.stringify(lerRoteiroSalvo({ sequencia }));
    expect(leitura).not.toMatch(/terça|a cada duas semanas/i);
    expect(leitura).toContain("4 horas de conversa");
    expect(JSON.stringify(sequencia)).toContain("terça");
  });
  it("registros cabem numa tela só, sem repetir texto", () => {
    const encontros = Array.from({ length: 13 }, (_, i) => ({
      numero: i + 1,
      trechos: [
        { rotulo: "Próximo passo", texto: "Reforçar o conteúdo/atividade" },
        { rotulo: "O que rolou", texto: `Montamos a etapa ${i + 1} do portfólio` },
      ],
    }));
    const curados = curarRegistros(encontros);
    const textos = curados.flatMap((e) => e.trechos.map((t) => t.texto));
    expect(textos).toHaveLength(MAX_ANOTACOES_REGISTROS);
    expect(new Set(textos).size).toBe(textos.length);
    expect(textos.filter((t) => t.startsWith("Reforçar"))).toHaveLength(1);
    // começo e fim da jornada ficam na pilha
    expect(curados[0].numero).toBe(1);
    expect(curados.at(-1)!.numero).toBe(13);

    // Uma nota por encontro: o segundo encontro não some da pilha.
    const dez = curarRegistros(
      Array.from({ length: 10 }, (_, i) => ({
        numero: i + 1,
        trechos: [{ rotulo: "O que rolou", texto: `Conversa ${i + 1}` }],
      })),
    );
    expect(dez.map((e) => e.numero)).toEqual([1, 2, 4, 6, 7, 10]);

    const longo = curarRegistros([
      { numero: 1, trechos: [{ rotulo: "x", texto: "Uma frase comprida. ".repeat(30) }] },
    ]);
    expect(longo[0].trechos[0].texto.length).toBeLessThanOrEqual(221);
    expect(longo[0].trechos[0].texto.endsWith("…")).toBe(true);

    const [tela] = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-mentor")).filter(
      (t) => t.tipo === "registros",
    );
    expect(tela).toBeDefined();
    const varias = {
      ...tela,
      registros: { sessao: false, encontros },
    } as typeof tela;
    const paginas = paginarTelas([varias]);
    expect(paginas).toHaveLength(1);
    expect(perguntaDaTela(paginas[0]).join(" ")).not.toMatch(/o que mais/i);
  });
});

