// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { CenaHorasAgregada } from "@/components/retrospectiva/cena-horas-agregada";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { montar } from "./dom";

type TelaHoras = Extract<TelaAgregada, { tipo: "horas" }>;

function tela(extra: Partial<TelaHoras> = {}): TelaHoras {
  return {
    id: "tela:cap-0:horas",
    tipo: "horas",
    etapa: "horas",
    indiceCapitulo: 0,
    trilha: "dpp",
    papel: "jovem",
    tituloAcessivel: "Horas de conversa",
    chavesOrigem: [],
    minutos: 1160,
    encontros: 14,
    escopo: "programa",
    ...extra,
  } as TelaHoras;
}

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  desmontar = undefined;
});

function texto(t: TelaHoras) {
  const m = montar(<CenaHorasAgregada tela={t} parado />);
  desmontar = m.desmontar;
  return m.alvo.textContent ?? "";
}

describe("CenaHorasAgregada", () => {
  it.each([
    ["programa", "horas e 20 minutos de conversa no programa"],
    ["mentoria", "horas e 20 minutos de conversa na mentoria"],
    ["especialista", "horas e 20 minutos de conversa com especialistas"],
  ] as const)("escopo %s diz de que conversas é a soma", (escopo, esperado) => {
    const t = texto(tela({ escopo }));

    expect(t).toContain(esperado);
    expect(t).toContain("Tudo isso de conversa.");
    expect(t).not.toContain("E quanto tempo deu?");
  });

  it("mentor no escopo especialista diz que deu as sessões", () => {
    const t = texto(
      tela({ papel: "mentor", escopo: "especialista", minutos: 1380 }),
    );

    expect(t).toContain("horas como especialista");
    expect(t).not.toContain("com especialistas");
  });

  it("singular e minutos abaixo de uma hora", () => {
    expect(texto(tela({ minutos: 60 }))).toContain("hora de conversa no programa");
    desmontar?.();
    const curto = texto(tela({ minutos: 45 }));
    expect(curto).toContain("minutos de conversa no programa");
    expect(curto).not.toContain("horas");
  });
});
