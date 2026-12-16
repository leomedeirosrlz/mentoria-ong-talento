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
    ["programa", "horas e 20 minutos de conversa no programa", "meio dia de conversa!"],
    ["mentoria", "horas e 20 minutos de conversa na mentoria", "meio dia de mentoria!"],
    ["especialista", "horas e 20 minutos de conversa com especialistas", "meio dia de sessões!"],
  ] as const)("escopo %s diz de que conversas é a soma", (escopo, esperado, fecho) => {
    const t = texto(tela({ escopo }));

    expect(t).toContain(esperado);
    // 19 h 20: o fecho compara com meio dia, na palavra do escopo.
    expect(t).toContain(`Isso é mais do que ${fecho}`);
    expect(t).not.toContain("Tudo isso de conversa.");
    expect(t).not.toContain("E quanto tempo deu?");
  });

  it("com sessão combinada, diz de quantas conversas vem a soma", () => {
    const t = texto(tela({ escopo: "mentoria", minutos: 435, conversas: 10 }));
    expect(t).toContain("Foram 10 conversas: algumas valeram por dois encontros.");
  });

  it("sem sessão combinada, não fala de conversas", () => {
    expect(texto(tela({ escopo: "mentoria", conversas: 14 }))).not.toContain("Foram");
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
