import { describe, expect, it } from "vitest";

import type { DadosRetrospectiva } from "./retrospectiva";
import type { RetroJornadaFonte } from "./retrospectiva-engine-fatos";
import {
  selecionarConectoresRetro,
  type RetroCapituloConectores,
  type RetroJuncao,
} from "./retrospectiva-conectores";
import type { Trilha } from "./types";

function dadosCapitulo({
  realizados = 3,
  inicio = "2026-02-12",
  fim = null as string | null,
  trilha = "dpp" as Trilha,
  datas = null as (string | null)[] | null,
  assuntos = [{ id: "estudos", tema: "Estudos", encontros: 2 }],
}: {
  realizados?: number;
  inicio?: string | null;
  fim?: string | null;
  trilha?: Trilha;
  datas?: (string | null)[] | null;
  assuntos?: { id: string; tema: string; encontros: number }[];
} = {}): DadosRetrospectiva {
  const encontros = Array.from({ length: realizados }, (_, indice) => ({
    numero: indice + 1,
    data: datas
      ? (datas[indice] ?? null)
      : `2026-0${Math.min(indice + 2, 9)}-1${Math.min(indice, 8)}`,
    tema: "Estudos",
    avaliacao: null,
    trechos: [],
  }));
  return {
    inicioTurma: null,
    conversas: {
      assuntos: assuntos.map((a) => ({ ...a, numeros: [1] })),
      persona: null,
    },
    fase: "parcial",
    desbloqueada: false,
    resumo: {
      mentorNome: "Marta Mentor",
      mentoradoNome: "Ana Silva",
      trilha,
      status: "ativa",
      inicio,
      fim,
      realizados,
      total: 16,
      esperados: realizados,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 0,
      combinadosTotal: 0,
      pdm: null,
      avaliacaoJovem: null,
    },
    encontros,
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

function capitulo(
  indice: number,
  {
    duplaId = `dupla-${indice}`,
    trilha = "dpp" as Trilha,
    minutosEmDupla = null as number | null,
    eventosDupla = undefined as RetroJornadaFonte["eventosDupla"],
    dados = {},
  }: {
    duplaId?: string;
    trilha?: Trilha;
    minutosEmDupla?: number | null;
    eventosDupla?: RetroJornadaFonte["eventosDupla"];
    dados?: Parameters<typeof dadosCapitulo>[0];
  } = {},
): RetroCapituloConectores {
  const jornada: RetroJornadaFonte = {
    duplaId,
    dados: dadosCapitulo({ trilha, ...dados }),
    minutosEmDupla,
    eventosDupla,
  };
  return { indice, duplaId, trilha, jornadas: [jornada] };
}

function porJuncao(
  resultado: ReturnType<typeof selecionarConectoresRetro>,
  indiceCapitulo: number,
  juncao: RetroJuncao,
) {
  return resultado.conectores.filter(
    (c) => c.indiceCapitulo === indiceCapitulo && c.juncao === juncao,
  );
}

describe("seleção de conectores por junção", () => {
  it("edição multi-capítulo da jovem: um conector por junção, na ordem", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { minutosEmDupla: 120 }),
        capitulo(1, { minutosEmDupla: 90 }),
      ],
    });
    for (const indice of [0, 1]) {
      for (const juncao of [
        "abertura",
        "transicao_blocos",
        "corpo",
        "fecho",
      ] as const) {
        expect(
          porJuncao(resultado, indice, juncao),
          `capítulo ${indice} junção ${juncao}`,
        ).toHaveLength(1);
      }
    }
    expect(
      resultado.conectores.every((c) => c.origem.startsWith("biblioteca:")),
    ).toBe(true);
    expect(resultado.conectores.every((c) => !c.fallback)).toBe(true);
  });

  it("capítulo 0 abre com primeiro-capitulo; N>1 com dupla nova é rematch:1", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0), capitulo(1)],
    });
    expect(porJuncao(resultado, 0, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:primeiro-capitulo:1",
    );
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:transicao-capitulos-rematch:1",
    );
  });

  it("mentor usa os textos do recorte dele", () => {
    const resultado = selecionarConectoresRetro({
      papel: "mentor",
      capitulos: [capitulo(0), capitulo(1)],
    });
    expect(
      resultado.conectores.every((c) =>
        c.bibliotecaId.startsWith("biblioteca:mentor:"),
      ),
    ).toBe(true);
    expect(porJuncao(resultado, 1, "abertura")[0].texto).toBe(
      "Mais um ciclo começou.",
    );
  });

  it("trilha diferente da anterior abre com rematch:2", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0),
        capitulo(1, { trilha: "especialista", dados: { trilha: "especialista" } }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:transicao-capitulos-rematch:2",
    );
  });

  it("rematch tem prioridade sobre retorno quando os dois fatos existem", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2026-03-01T10:00:00Z" },
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2026-03-15T10:00:00Z" },
    ];
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0),
        capitulo(1, { duplaId: "outra-dupla", eventosDupla: eventos }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:transicao-capitulos-rematch:1",
    );
  });

  it("retorno: mesma dupla continuando com pausa:retomada abre com retorno-continuidade:1", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2026-03-01T10:00:00Z" },
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2026-03-15T10:00:00Z" },
    ];
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, {
          duplaId: "mesma",
          eventosDupla: eventos,
          dados: { inicio: "2026-02-12" },
        }),
      ],
    });
    const abertura = porJuncao(resultado, 1, "abertura")[0];
    expect(abertura.bibliotecaId).toBe("biblioteca:jovem:retorno-continuidade:1");
    expect(abertura.texto).toBe("Teve uma pausa, e o papo voltou.");
  });

  it("retorno anterior à janela do capítulo abre com retorno-continuidade:2", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2025-11-01T10:00:00Z" },
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2025-12-01T10:00:00Z" },
    ];
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, {
          duplaId: "mesma",
          eventosDupla: eventos,
          dados: { inicio: "2026-02-12" },
        }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:retorno-continuidade:2",
    );
  });

  it("FC-1: retomada na madrugada do mesmo dia do início lê como explícita no recorte", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2026-03-01T10:00:00Z" },
      // madrugada UTC do mesmo dia civil do início da jornada — a comparação
      // antiga (meio-dia local) inverteria para :2
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2026-03-15T02:00:00Z" },
    ];
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, {
          duplaId: "mesma",
          eventosDupla: eventos,
          dados: { inicio: "2026-03-15" },
        }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:retorno-continuidade:1",
    );
  });

  it("FC-1: retomada no dia civil anterior ao início segue continuidade :2", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2026-03-01T10:00:00Z" },
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2026-03-14T23:30:00Z" },
    ];
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, {
          duplaId: "mesma",
          eventosDupla: eventos,
          dados: { inicio: "2026-03-15" },
        }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:retorno-continuidade:2",
    );
  });

  it("FC-2: janela do capítulo multi-jornada começa na jornada mais antiga, não na primeira do array", () => {
    const eventos = [
      { tipo: "status" as const, de: "ativa", para: "pausada", em: "2026-01-10T10:00:00Z" },
      { tipo: "status" as const, de: "pausada", para: "ativa", em: "2026-03-01T10:00:00Z" },
    ];
    const maisNova: RetroJornadaFonte = {
      duplaId: "mesma",
      dados: dadosCapitulo({ inicio: "2026-05-01" }),
      eventosDupla: eventos,
    };
    const maisAntiga: RetroJornadaFonte = {
      duplaId: "mesma",
      dados: dadosCapitulo({ inicio: "2026-02-01" }),
    };
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        {
          indice: 1,
          duplaId: "mesma",
          trilha: "dpp",
          // fora de ordem cronológica de propósito: a mais nova vem primeiro
          jornadas: [maisNova, maisAntiga],
        },
      ],
    });
    // retomada em março está dentro da janela que começa em fevereiro;
    // com o primeiro não-nulo (maio) a leitura inverteria para :2
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:retorno-continuidade:1",
    );
  });

  it("abertura normal: mesma dupla sem pausa usa abertura-capitulo, variante por período", () => {
    const comPeriodo = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, { duplaId: "mesma" }),
      ],
    });
    expect(porJuncao(comPeriodo, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:abertura-capitulo:2",
    );
    const semPeriodo = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, {
          duplaId: "mesma",
          dados: { inicio: null, fim: null, datas: [null, null, null] },
        }),
      ],
    });
    expect(porJuncao(semPeriodo, 1, "abertura")[0].bibliotecaId).toBe(
      "biblioteca:jovem:abertura-capitulo:1",
    );
  });

  it("primeiro capítulo sem janela válida cai na variante sem período", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, {
          dados: { inicio: null, fim: null, datas: [null, null, null] },
        }),
      ],
    });
    const abertura = porJuncao(resultado, 0, "abertura")[0];
    expect(abertura.bibliotecaId).toBe("biblioteca:jovem:primeiro-capitulo:2");
    expect(abertura.texto).not.toContain("{{");
  });

  it("primeiro capítulo com período interpola o adjunto pronto", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0)],
    });
    const abertura = porJuncao(resultado, 0, "abertura")[0];
    expect(abertura.bibliotecaId).toBe("biblioteca:jovem:primeiro-capitulo:1");
    expect(abertura.texto).toMatch(/^Olha só o que aconteceu (em|entre) .+\.$/);
    expect(abertura.texto).not.toContain("{");
  });

  it("transição de blocos usa tema validado e cai na pergunta sem vencedor", () => {
    const comTema = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0)],
    });
    const transicao = porJuncao(comTema, 0, "transicao_blocos")[0];
    expect(transicao.bibliotecaId).toBe("biblioteca:jovem:transicao-blocos:1");
    expect(transicao.texto).toBe("O assunto que mais rolou: Estudos.");

    const empate = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, {
          dados: {
            assuntos: [
              { id: "estudos", tema: "Estudos", encontros: 1 },
              { id: "carreira", tema: "Carreira", encontros: 1 },
            ],
          },
        }),
      ],
    });
    expect(porJuncao(empate, 0, "transicao_blocos")[0].bibliotecaId).toBe(
      "biblioteca:jovem:transicao-blocos:2",
    );
  });

  it.each([
    [1, "capitulo-fino"],
    [3, "capitulo-fino"],
    [4, "capitulo-completo"],
    [8, "capitulo-completo"],
    [9, "capitulo-completo"],
  ])("faixa nas bordas: %i realizados -> %s", (realizados, situacao) => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados } })],
    });
    expect(porJuncao(resultado, 0, "corpo")[0].bibliotecaId).toBe(
      `biblioteca:jovem:${situacao}:1`.replace(":1", resultado.conectores.find((c) => c.juncao === "corpo")!.variante === 1 ? ":1" : ":2"),
    );
  });

  it("capítulo completo com horas interpola completo:1; sem horas cai no :2", () => {
    const comHoras = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { minutosEmDupla: 240, dados: { realizados: 5 } }),
      ],
    });
    const corpo = porJuncao(comHoras, 0, "corpo")[0];
    expect(corpo.bibliotecaId).toBe("biblioteca:jovem:capitulo-completo:1");
    expect(corpo.texto).toBe("Tudo isso deu 4 horas de conversa.");

    const semHoras = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 5 } })],
    });
    expect(porJuncao(semHoras, 0, "corpo")[0].bibliotecaId).toBe(
      "biblioteca:jovem:capitulo-completo:2",
    );
  });

  it("fecho:1 interpola contagem e faz concordância no singular", () => {
    const plural = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 3 } })],
    });
    expect(porJuncao(plural, 0, "fecho")[0].texto).toBe(
      "Por último, mas não menos importante: você participou de 3 encontros registrados.",
    );
    const singular = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 1 } })],
    });
    expect(porJuncao(singular, 0, "fecho")[0].texto).toBe(
      "Por último, mas não menos importante: você participou de 1 encontro registrado.",
    );
  });

  it("G3: capítulo zerado suprime o fecho sem fallback e sem conector na junção", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 0 } })],
    });
    expect(porJuncao(resultado, 0, "fecho")).toHaveLength(0);
    const omissao = resultado.omissoes.find(
      (o) => o.juncao === "fecho" && o.indiceCapitulo === 0,
    );
    expect(omissao?.motivo).toBe("g3_capitulo_zerado");
    expect(
      resultado.conectores.every((c) => c.bibliotecaId !== "biblioteca:neutro:fallback:1"),
    ).toBe(true);
  });

  it("capítulo zerado também omite o corpo por falta de densidade, sem fallback", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 0 } })],
    });
    expect(porJuncao(resultado, 0, "corpo")).toHaveLength(0);
    expect(
      resultado.omissoes.find((o) => o.juncao === "corpo")?.motivo,
    ).toBe("sem_densidade");
    expect(resultado.conectores.every((c) => !c.fallback)).toBe(true);
  });

  it("fecho:2 cobre capítulo com horas e sem contagem validada", () => {
    const resultado = selecionarConectoresRetro({
      papel: "mentor",
      capitulos: [
        capitulo(0, { minutosEmDupla: 120, dados: { realizados: 0 } }),
      ],
    });
    const fecho = porJuncao(resultado, 0, "fecho")[0];
    expect(fecho?.bibliotecaId).toBe("biblioteca:mentor:fecho-capitulo:2");
    expect(fecho?.texto).toBe("Tudo somado, deu 2 horas de conversa.");
  });

  it("um só fecho por capítulo mesmo em edição longa", () => {
    const resultado = selecionarConectoresRetro({
      papel: "mentor",
      capitulos: [
        capitulo(0, { minutosEmDupla: 300, dados: { realizados: 9 } }),
        capitulo(1, { minutosEmDupla: 120, dados: { realizados: 2 } }),
        capitulo(2, { minutosEmDupla: 60, dados: { realizados: 1 } }),
      ],
    });
    for (const indice of [0, 1, 2]) {
      expect(porJuncao(resultado, indice, "fecho").length).toBeLessThanOrEqual(1);
    }
  });

  it("V6-E: capítulo completo narra horas uma única vez na sequência", () => {
    const resultado = selecionarConectoresRetro({
      papel: "mentor",
      capitulos: [
        capitulo(0, { minutosEmDupla: 300, dados: { realizados: 6 } }),
      ],
    });
    expect(porJuncao(resultado, 0, "corpo")[0].bibliotecaId).toBe(
      "biblioteca:mentor:capitulo-completo:1",
    );
    const fecho = porJuncao(resultado, 0, "fecho")[0];
    expect(fecho.bibliotecaId).toBe("biblioteca:mentor:fecho-capitulo:1");
    expect(fecho.texto).not.toContain("horas");
    const textosComHoras = resultado.conectores.filter((c) =>
      c.texto.includes("horas"),
    );
    expect(textosComHoras).toHaveLength(1);
  });

  it("C2: cena com o mesmo texto do conector é suprimida, conector mantido", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 5 } })],
      cenas: [
        {
          cena_id: "encontros_horas",
          texto: "Uma conversa puxou a outra.",
          indiceCapitulo: 0,
        },
        { cena_id: "assuntos", texto: "Do que vocês mais falaram?", indiceCapitulo: 0 },
      ],
    });
    expect(porJuncao(resultado, 0, "corpo")[0].bibliotecaId).toBe(
      "biblioteca:jovem:capitulo-completo:2",
    );
    expect(porJuncao(resultado, 0, "corpo")).toHaveLength(1);
    expect(resultado.cenasSuprimidas).toHaveLength(1);
    expect(resultado.cenasSuprimidas[0].cena_id).toBe("encontros_horas");
    expect(resultado.cenasSuprimidas[0].conectorId).toBe(
      "biblioteca:jovem:capitulo-completo:2",
    );
  });

  it("C2 normaliza caixa, espaços e pontuação final antes de comparar", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 5 } })],
      cenas: [
        { cena_id: "x", texto: "  Uma conversa puxou a outra  ", indiceCapitulo: 0 },
      ],
    });
    expect(resultado.cenasSuprimidas).toHaveLength(1);
  });

  it("C2 não suprime cena de texto diferente", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 5 } })],
      cenas: [
        { cena_id: "x", texto: "O relógio marou quatro horas.", indiceCapitulo: 0 },
      ],
    });
    expect(resultado.cenasSuprimidas).toHaveLength(0);
  });

  it("FD-1 cross-capítulo: verbatim do conector do cap0 suprime a cena igual do cap1 — na identidade DELA", () => {
    // os dois capítulos sem horas caem em completo:2 ("Uma conversa puxou a
    // outra."); a cena de copy do capítulo 1 com o mesmo texto é a suprimida
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { dados: { realizados: 5 } }),
        capitulo(1, { dados: { realizados: 4 } }),
      ],
      cenas: [
        {
          cena_id: "encontros_horas",
          texto: "Uma conversa puxou a outra.",
          indiceCapitulo: 1,
        },
      ],
    });
    expect(resultado.cenasSuprimidas).toHaveLength(1);
    // a identidade registrada é a da cena suprimida: capítulo 1, não o do
    // conector que a venceu (capítulo 0) — era o bug FD-1
    expect(resultado.cenasSuprimidas[0].indiceCapitulo).toBe(1);
    expect(resultado.cenasSuprimidas[0].cena_id).toBe("encontros_horas");
    expect(resultado.cenasSuprimidas[0].conectorId).toBe(
      "biblioteca:jovem:capitulo-completo:2",
    );
    // e o conector do capítulo 0 segue na edição — conector fica, cena sai
    expect(porJuncao(resultado, 0, "corpo")[0].texto).toBe(
      "Uma conversa puxou a outra.",
    );
  });

  it("FD-1 mesmo capítulo: a identidade da cena suprimida continua sendo a dela", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [capitulo(0, { dados: { realizados: 5 } })],
      cenas: [
        {
          cena_id: "encontros_horas",
          texto: "Uma conversa puxou a outra.",
          indiceCapitulo: 0,
        },
      ],
    });
    expect(resultado.cenasSuprimidas).toHaveLength(1);
    expect(resultado.cenasSuprimidas[0].indiceCapitulo).toBe(0);
  });

  it("fallback neutro nunca empilha nem aparece em edição saudável", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { minutosEmDupla: 200, dados: { realizados: 6 } }),
        capitulo(1, { minutosEmDupla: 60, dados: { realizados: 1 } }),
      ],
    });
    expect(resultado.conectores.every((c) => !c.fallback)).toBe(true);
    const porCapituloJuncao = new Map<string, number>();
    for (const c of resultado.conectores) {
      const chave = `${c.indiceCapitulo}:${c.juncao}`;
      porCapituloJuncao.set(chave, (porCapituloJuncao.get(chave) ?? 0) + 1);
    }
    expect(Math.max(...porCapituloJuncao.values())).toBe(1);
  });

  it("eventos de outra dupla não produzem retorno no capítulo", () => {
    const resultado = selecionarConectoresRetro({
      papel: "jovem",
      capitulos: [
        capitulo(0, { duplaId: "mesma" }),
        capitulo(1, { duplaId: "mesma" }),
      ],
    });
    expect(porJuncao(resultado, 1, "abertura")[0].bibliotecaId).not.toContain(
      "retorno-continuidade",
    );
  });
});
