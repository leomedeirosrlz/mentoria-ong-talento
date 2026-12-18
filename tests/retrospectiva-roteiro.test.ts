import { describe, expect, it } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import {
  agruparCenasEmTelas,
  duracaoDaTelaAgregada,
  rodapeDoPrimeiroDia,
} from "@/lib/retrospectiva-agregada-telas";
import {
  apurarCapitulo,
  lerRoteiroSalvo,
  narrarCapitulo,
} from "@/lib/retrospectiva-roteiro";
import type {
  CenaSpec,
  CopyDoCapitulo,
} from "@/lib/retrospectiva-edicao-cenas";

describe("Roteiro da demo e da edição gerada", () => {
  for (const papel of ["jovem", "mentor"] as const) {
    it(`quatro encontros na edição breve de ${papel}, sem duplicar a narração`, () => {
      const cenas = obterCenasAgregadasDemo(`breve-${papel}`);
      const telas = agruparCenasEmTelas(cenas);
      expect(telas.map((t) => t.tipo)).toEqual([
        "abertura",
        "capa_capitulo",
        "numeros_trilha",
        "horas",
        "fecho_capitulo",
        "card",
      ]);
      const periodo = { inicio: "2026-02-03", fim: "2026-03-17" };
      expect(telas[1]).toMatchObject({
        capa: periodo,
      });
      expect(telas[2]).toMatchObject({
        numeros: { realizados: 4, duracao: { dias: 42 } },
      });
      expect(telas.at(-1)).toMatchObject({
        payload: {
          periodo,
          realizados: 4,
        },
      });
      const texto = cenas
        .flatMap((c) => (c.tipo === "conector" ? [c.texto] : []))
        .join(" ");
      // As horas têm tela própria; a Liza não as repete (spec 034).
      expect(telas[3]).toMatchObject({ tipo: "horas", minutos: 240 });
      expect(texto).not.toMatch(/4 horas/);
      expect(telas.at(-2)).toMatchObject({
        conector: { texto: expect.stringMatching(/primeira conversa.*\?$/) },
      });
      expect(texto).toContain(
        papel === "mentor" ? "abriu espaço" : "você tinha vontade",
      );
      expect(texto).not.toMatch(
        /4 de 4|contagem|janeiro|primeiro encontro|assunto|no relógio/i,
      );
      expect(cenas.some((c) => c.tipo === "copy")).toBe(false);
    });

    it(`preserva as três etapas, os instrumentos e o recorte de ${papel}`, () => {
      const cenas = obterCenasAgregadasDemo(`agregado-${papel}`);
      const telas = agruparCenasEmTelas(cenas);
      const completas = telas.filter((t) => t.tipo === "numeros_trilha");
      expect(completas.map((t) => t.numeros?.realizados)).toEqual(
        papel === "mentor" ? [12, 6, 4] : [8, 6, 4],
      );
      for (const t of completas)
        expect(t.trilhaMomento?.encontros).toHaveLength(t.numeros!.realizados);
      expect(telas.at(-1)).toMatchObject({
        payload: {
          realizados: papel === "mentor" ? 22 : 18,
          encontrosDpp: papel === "mentor" ? 18 : 14,
          sessoesEspecialista: 4,
          fase: "parcial",
        },
      });
      const ordem = telas.map((t) => t.tipo);
      expect(ordem).toEqual(
        expect.arrayContaining(
          papel === "mentor"
            ? ["registros", "competencias"]
            : ["roda", "plano"],
        ),
      );
      expect(ordem.filter((t) => t === "fecho_capitulo")).toHaveLength(1);
      const falas = cenas.filter((c) => c.tipo === "conector");
      expect(new Set(falas.map((c) => c.texto)).size).toBe(falas.length);
      expect(
        falas.every((c) =>
          c.bibliotecaId.startsWith(`biblioteca:${papel}:roteiro-`),
        ),
      ).toBe(true);
      if (papel === "mentor")
        expect(JSON.stringify(cenas)).not.toMatch(
          /Bia|Declaração de Visão|jornadas/,
        );
    });
  }

  it("liga parcerias simultâneas sem anunciar um fim e não infere agenda fixa de datas iguais", () => {
    const fatos = apurarCapitulo([
      {
        tipo: "capa",
        jovem: null,
        mentor: "Alex",
        trilha: "dpp",
        fase: "parcial",
        emAndamento: true,
        inicio: null,
        fim: null,
      },
      {
        tipo: "trilha",
        total: 3,
        sessao: false,
        encontros: ["2026-02-07", "2026-02-14", "2026-02-21"].map(
          (data, i) => ({ numero: i + 1, data, tema: null, avaliacao: null }),
        ),
      },
    ]);
    for (const papel of ["mentor", "jovem"] as const) {
      const falas = (anteriores: (typeof fatos)[]) =>
        narrarCapitulo(
          fatos,
          papel,
          anteriores.length,
          true,
          undefined,
          undefined,
          false,
          anteriores,
          new Set(),
        );
      expect(JSON.stringify([fatos, falas([])])).not.toMatch(
        /sábado|semanal|toda semana|quinzenal|diaDaSemana/i,
      );
      const ponte = falas([fatos]).find((c) => c.juncao === "abertura");
      expect(ponte?.texto).toMatch(/outra (pessoa|parceria)/);
      expect(ponte?.texto).not.toMatch(/mudou|terminou|depois|acabou/i);
    }
  });

  it("retoma na virada um assunto real e fecha a história voltando à abertura", () => {
    for (const papel of ["mentor", "jovem"] as const) {
      const falas = obterCenasAgregadasDemo(`agregado-${papel}`).filter(
        (c) => c.tipo === "conector",
      );
      const ganchos = falas.filter((c) => c.juncao === "abertura");
      expect(ganchos.map((c) => c.indiceCapitulo)).toEqual([0, 1, 2]);
      expect(ganchos[0].texto).toMatch(
        papel === "mentor" ? /anotou o que ouviu/ : /planos/,
      );
      expect(ganchos[1].texto).toMatch(/currículo/i);
      expect(ganchos[2].texto).toMatch(/portfólio/i);
      expect(falas.at(-1)?.texto).toMatch(
        papel === "mentor" ? /escreveria/ : /planos/,
      );
    }
  });

  it("o tempo acompanha a fala, os registros e o ciclo completo da Roda", () => {
    const telas = agruparCenasEmTelas(
      obterCenasAgregadasDemo("agregado-mentor"),
    );
    const capa = telas.find((t) => t.tipo === "capa_capitulo");
    const notas = telas.find((t) => t.tipo === "registros");
    if (!capa?.conector || !notas) throw new Error("Faltam abertura ou notas");
    expect(duracaoDaTelaAgregada(notas)).toBeGreaterThan(11500);
    // Sem o primeiro dia, a capa é a fala do roteiro: o tempo segue a fala.
    const semDia = { ...capa, primeiraData: null };
    expect(
      duracaoDaTelaAgregada({
        ...semDia,
        conector: { ...capa.conector, texto: "Uma frase." },
      }),
    ).toBeLessThan(duracaoDaTelaAgregada(semDia));
    // Com o primeiro dia, a fala dos registros fica para a tela deles.
    if (capa.primeiraData)
      expect(rodapeDoPrimeiroDia(capa)).not.toBe(capa.conector.texto);
    const roda = agruparCenasEmTelas(
      obterCenasAgregadasDemo("agregado-jovem"),
    ).find((t) => t.tipo === "roda");
    if (!roda) throw new Error("Falta a roda");
    expect(duracaoDaTelaAgregada(roda)).toBeGreaterThanOrEqual(3150 + 8 * 2900);
  });

  it("não confunde horário UTC, ordem de cadastro ou data inválida com cadência", () => {
    const datas = [
      "2026-03-04T01:00:00Z",
      "2026-02-03",
      "2026-02-17",
      "2026-02-30",
      null,
    ];
    const f = apurarCapitulo([
      {
        tipo: "trilha",
        total: 5,
        sessao: false,
        encontros: datas.map((data, i) => ({
          data,
          numero: i + 1,
          tema: "Encontro 1",
          avaliacao: null,
        })),
      },
    ]);
    expect(f).toMatchObject({
      inicio: "2026-02-03",
      fim: "2026-03-03",
      completo: false,
      realizados: 5,
    });
    expect(JSON.stringify(f)).not.toContain("Encontro 1");
    expect(JSON.stringify(f)).toContain("2026-03-03");
  });

  it("recompõe a versão v7 sem gravar, preserva texto validado e respeita omissão manual", () => {
    const antiga: CenaSpec[] = obterCenasAgregadasDemo("breve-mentor");
    const abertura = antiga.find(
      (c) => c.tipo === "conector" && c.juncao === "abertura",
    );
    if (abertura?.tipo !== "conector") throw new Error("Sem abertura");
    abertura.bibliotecaId = "biblioteca:mentor:primeiro-capitulo:1";
    const fecho = antiga.find(
      (c) => c.tipo === "conector" && c.juncao === "fecho",
    );
    if (fecho?.tipo !== "conector") throw new Error("Sem fecho");
    fecho.bibliotecaId = "biblioteca:neutro:fallback:1";
    const texto = "A jornada começou em 3 de fevereiro.";
    antiga.splice(
      2,
      0,
      {
        tipo: "copy",
        indiceCapitulo: 0,
        chave: "copy:0:abertura",
        texto,
        fatoOrigem: "encontro:primeiro",
        cenaId: "abertura",
      },
      {
        tipo: "copy",
        indiceCapitulo: 0,
        chave: "copy:0:perfil",
        texto: "Texto validado",
        fatoOrigem: "persona:1",
        cenaId: "perfil",
      },
    );
    const copyPorCapitulo: CopyDoCapitulo[] = [
      {
        indiceCapitulo: 0,
        duplaId: "demo",
        omissoes: [],
        cenas: [
          {
            origem: "fallback",
            cena_id: "abertura",
            texto,
            fato_origem: "encontro:primeiro",
            confianca: "alta",
          },
        ],
      },
    ];
    const antes = JSON.stringify(antiga);
    const depois = lerRoteiroSalvo({ sequencia: antiga, copyPorCapitulo });
    expect(JSON.stringify(antiga)).toBe(antes);
    expect(JSON.stringify(depois)).not.toContain(texto);
    expect(JSON.stringify(depois)).toContain("Texto validado");
    expect(
      depois.some((c) => c.tipo === "conector" && c.juncao === "fecho"),
    ).toBe(false);
    expect(lerRoteiroSalvo({ sequencia: depois, copyPorCapitulo })).toEqual(
      depois,
    );
  });
});
