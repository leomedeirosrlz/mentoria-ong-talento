import { describe, expect, it } from "vitest";
import {
  devidosDaDupla,
  jornadaDaDupla,
  passosDaTrilha,
  saudadeDaDupla,
} from "@/lib/ciclo";
import type { DuplaPlano } from "@/lib/types";
import {
  CICLO_16,
  dt,
  encAgendado,
  encRealizado,
  mkDupla,
} from "./helpers";

const PASSOS = passosDaTrilha("dpp", CICLO_16);
const HOJE = dt("2025-10-22"); // encontros 1, 2 e 3 já venceram

function mkPlano(over: Partial<DuplaPlano> = {}): DuplaPlano {
  return {
    id: "pl-1",
    dupla_id: "d-1",
    status: "aceito",
    escopo: { numeros: [] },
    versao: 1,
    proposto_por: null,
    proposto_via: "app",
    aprovado_por: null,
    aprovado_lado: null,
    aprovado_em: null,
    contestado_por: null,
    contestado_motivo: null,
    contestado_em: null,
    expira_em: "2025-11-30T23:59:59-03:00",
    concluido_em: null,
    created_at: "2025-10-20T00:00:00-03:00",
    updated_at: "2025-10-20T00:00:00-03:00",
    ...over,
  };
}

describe("devidosDaDupla — classificação e paridade", () => {
  it("distingue atraso, pendência de registro e limbo sem tratá-los como a mesma coisa", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      encontros: [
        encRealizado(1, "2025-10-07", null), // realizado sem registro
        encAgendado(2, "2025-10-14"), // vencido sem confirmação = limbo
        // encontro 3 sem row = atraso
      ],
    });

    expect(devidosDaDupla(dupla, CICLO_16, HOJE).map((d) => [d.numero, d.tipo])).toEqual([
      [1, "pendencia_registro"],
      [2, "limbo"],
      [3, "atraso"],
    ]);

    // CHK-A22 — divergência proposital documentada: o semáforo resume a
    // pendência a um booleano e desconta o limbo do atraso; o helper devolve
    // cada item com causa própria porque o snapshot S0 precisa dessa distinção.
    const saude = saudadeDaDupla(dupla, CICLO_16, HOJE);
    expect(saude.registroPendente).toBe(true);
    expect(saude.esperado - saude.feitos).toBe(1); // só o atraso do nº 3
    expect(
      devidosDaDupla(dupla, CICLO_16, HOJE).filter((d) => d.tipo === "atraso")
    ).toHaveLength(1);

    const jornada = jornadaDaDupla(dupla, PASSOS, HOJE);
    expect(jornada.nos.slice(0, 3).map((n) => n.estado)).toEqual([
      "pendente_registro",
      "limbo",
      "futuro",
    ]);
  });

  it("nao_aconteceu continua devendo como atraso, nunca como resolvido ou feito", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      encontros: [
        encRealizado(1, "2025-10-07"),
        { ...encAgendado(2, "2025-10-14"), status: "nao_aconteceu" as const },
      ],
    });
    const devidos = devidosDaDupla(dupla, CICLO_16, HOJE);
    expect(devidos.find((d) => d.numero === 2)).toMatchObject({ tipo: "atraso" });
    const jornada = jornadaDaDupla(dupla, PASSOS, HOJE);
    expect(jornada.nos[1].estado).toBe("nao_aconteceu");
    expect(jornada.feitos).toBe(1);
  });

  it("data futura só tira o devido com plano aceito/ativo, número no escopo e row futura", () => {
    const rowFutura = encAgendado(2, "2025-10-28");
    const base = mkDupla({
      iniciada_em: "2025-10-01",
      encontros: [encRealizado(1, "2025-10-07"), rowFutura],
    });
    const semPlano = devidosDaDupla(base, CICLO_16, HOJE);
    expect(semPlano.find((d) => d.numero === 2)?.tipo).toBe("atraso");

    const proposto = devidosDaDupla(
      mkDupla({
        ...base,
        planos: [mkPlano({ status: "proposto", escopo: { numeros: [2] } })],
      }),
      CICLO_16,
      HOJE
    );
    expect(proposto.find((d) => d.numero === 2)?.tipo).toBe("atraso");

    const aceito = devidosDaDupla(
      mkDupla({
        ...base,
        planos: [mkPlano({ status: "aceito", escopo: { numeros: [2] } })],
      }),
      CICLO_16,
      HOJE
    );
    expect(aceito.some((d) => d.numero === 2)).toBe(false);

    const foraDoEscopo = devidosDaDupla(
      mkDupla({
        ...base,
        planos: [mkPlano({ status: "ativo", escopo: { numeros: [3] } })],
      }),
      CICLO_16,
      HOJE
    );
    expect(foraDoEscopo.find((d) => d.numero === 2)?.tipo).toBe("atraso");
  });
});
