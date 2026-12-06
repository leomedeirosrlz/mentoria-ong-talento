import { describe, expect, it } from "vitest";
import { mostrarCombinarPlanoJovem } from "@/lib/plano-gate-jovem";
import type { JovemJornadaDados } from "@/lib/jornada";
import type { JovemEncontro, JovemRecesso } from "@/lib/queries-jovem";
import type { DuplaRegularizacao, JovemDupla } from "@/lib/types";
import { CRON_T1, dt, encAgendado, encRealizado } from "./helpers";

const DUPLA_ID = "d-1";

function eventoJornada(
  numero: number | null,
  data: string,
  tipo: "encontro" | "recesso" | "evento_encerramento" = "encontro"
) {
  return { numero, data, tipo, fase: null, instrumentos: [] };
}

const CRONOGRAMA_CURTO = [
  eventoJornada(1, "2025-10-07"),
  eventoJornada(2, "2025-10-14"),
  eventoJornada(3, "2025-10-21"),
  eventoJornada(4, "2025-10-28"),
];

function jornada(
  cronograma: JovemJornadaDados["cronograma"] = CRONOGRAMA_CURTO
): JovemJornadaDados {
  return {
    dupla_id: DUPLA_ID,
    cronograma,
    instrumentos: [],
    avaliacao_360: [],
  };
}

function dupla(): JovemDupla {
  return {
    id: DUPLA_ID,
    cronograma_id: CRON_T1,
    status: "ativa",
    iniciada_em: "2025-10-01",
    trilha: "dpp",
  } as JovemDupla;
}

function gate(input: {
  hoje: string;
  encontros?: readonly JovemEncontro[];
  recessos?: readonly JovemRecesso[];
  regularizacao?: DuplaRegularizacao | null;
  cronograma?: JovemJornadaDados["cronograma"];
}) {
  return mostrarCombinarPlanoJovem({
    dupla: dupla(),
    jornada: jornada(input.cronograma),
    encontros: input.encontros ?? [],
    recessos: input.recessos ?? [],
    regularizacao: input.regularizacao ?? null,
    hoje: dt(input.hoje),
  });
}

describe("mostrarCombinarPlanoJovem", () => {
  it("exige pelo menos dois passos agendáveis na recuperação", () => {
    const encontros = [encRealizado(1, "2025-10-07")];
    const cronogramaDeDoisPassos = [
      eventoJornada(1, "2025-10-07"),
      eventoJornada(2, "2025-10-14"),
    ];
    expect(
      gate({
        hoje: "2025-10-20",
        encontros,
        cronograma: cronogramaDeDoisPassos,
      })
    ).toBe(false);
    expect(gate({ hoje: "2025-10-23", encontros })).toBe(true);
  });

  it("passo futuro já agendado fica travado e não conta no mínimo de dois", () => {
    const encontros = [
      encRealizado(1, "2025-10-07"),
      encAgendado(3, "2025-10-21"),
    ];
    // Só o passo 2 é agendável; o 3 entra como travado no planner.
    expect(
      gate({
        hoje: "2025-10-20",
        encontros,
        cronograma: [
          eventoJornada(1, "2025-10-07"),
          eventoJornada(2, "2025-10-14"),
          eventoJornada(3, "2025-10-21"),
        ],
      })
    ).toBe(false);
  });

  it("regularização viva cobre a dívida sem transformar o passo em realizado", () => {
    const encontros = [encRealizado(1, "2025-10-07")];
    expect(gate({ hoje: "2025-10-23", encontros })).toBe(true);
    expect(
      gate({
        hoje: "2025-10-23",
        encontros,
        regularizacao: { numeros: [2], anulada_em: null },
      })
    ).toBe(false);
  });

  it("recesso declarado como atravessado muda o portão pela projeção real do planner", () => {
    const cronograma = [
      eventoJornada(1, "2025-10-07"),
      eventoJornada(2, "2025-10-14"),
      eventoJornada(3, "2025-10-21"),
    ];
    const encontros = [encRealizado(1, "2025-10-07")];
    const recesso = {
      ciclo_evento_id: "recesso-teste",
      data: "2025-10-15",
      data_fim: "2025-10-22",
      declarado_em: "2025-10-14T12:00:00-03:00",
    };

    // Atravessando o recesso, o passo 2 cabe antes do 3 vencer: só um
    // agendável, então o cartão não abre. Pausando no recesso, o 3 vence no
    // caminho e a recuperação passa a ter dois passos agendáveis.
    expect(
      gate({
        hoje: "2025-10-14",
        encontros,
        cronograma,
        recessos: [{ ...recesso, usa: false }],
      })
    ).toBe(false);
    expect(
      gate({
        hoje: "2025-10-14",
        encontros,
        cronograma,
        recessos: [{ ...recesso, usa: true }],
      })
    ).toBe(true);
  });

  it("sem dupla/cronograma correspondente não promete âncora que não existirá", () => {
    expect(
      mostrarCombinarPlanoJovem({
        dupla: null,
        jornada: jornada(),
        encontros: [],
        recessos: [],
        regularizacao: null,
        hoje: dt("2025-10-23"),
      })
    ).toBe(false);
    expect(
      mostrarCombinarPlanoJovem({
        dupla: dupla(),
        jornada: { ...jornada(), dupla_id: "outra" },
        encontros: [],
        recessos: [],
        regularizacao: null,
        hoje: dt("2025-10-23"),
      })
    ).toBe(false);
  });
});
