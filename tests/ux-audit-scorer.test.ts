// Scorer do piloto de UX: média ponderada exata do exemplo do plano,
// null quando falta evidência (nunca 0, nunca "aprovado") e bloqueio
// crítico de a11y independente da média.

import { describe, expect, it } from "vitest";
import { pontuarUx, prioridade } from "@/lib/ux-audit/scorer";

const COMPLETO = {
  hierarquia: 85,
  usabilidade: 65,
  carga: 55,
  a11y: 72,
  consistencia: 80,
  responsividade: 75,
  feedback: 40,
};

describe("pontuarUx", () => {
  it("exemplo do plano: 85/65/55/72/80/75/40 → 70.15", () => {
    const r = pontuarUx(COMPLETO);
    expect(r.media).toBe(70.15);
    expect(r.veredito).toBe("pontuado");
    expect(r.faltantes).toEqual([]);
    expect(r.bloqueadoCriticoA11y).toBe(false);
  });

  it("dimensão sem evidência (null ou ausente) → média null, nunca aprovação", () => {
    const r = pontuarUx({ ...COMPLETO, feedback: null });
    expect(r.media).toBeNull();
    expect(r.veredito).toBe("sem-evidencia");
    expect(r.faltantes).toEqual(["feedback"]);

    const semChave = { ...COMPLETO } as Record<string, number>;
    delete semChave.carga;
    const r2 = pontuarUx(semChave);
    expect(r2.media).toBeNull();
    expect(r2.faltantes).toEqual(["carga"]);
  });

  it("violação crítica de a11y bloqueia mesmo com média alta", () => {
    const r = pontuarUx(
      { hierarquia: 100, usabilidade: 100, carga: 100, a11y: 100, consistencia: 100, responsividade: 100, feedback: 100 },
      { violacoesCriticasA11y: 3 }
    );
    expect(r.media).toBe(100);
    expect(r.bloqueadoCriticoA11y).toBe(true);
    expect(r.veredito).toBe("bloqueado");
  });

  it("bloqueio tem precedência sobre sem-evidencia", () => {
    const r = pontuarUx({ a11y: 10 }, { violacoesCriticasA11y: 1 });
    expect(r.veredito).toBe("bloqueado");
    expect(r.media).toBeNull();
  });

  it("dimensão fora de 0-100 lança RangeError", () => {
    expect(() => pontuarUx({ ...COMPLETO, carga: 101 })).toThrow(RangeError);
    expect(() => pontuarUx({ ...COMPLETO, carga: -1 })).toThrow(RangeError);
    expect(() => pontuarUx({ ...COMPLETO, carga: Number.NaN })).toThrow(RangeError);
  });
});

describe("prioridade P = S×F×I×C/E", () => {
  it("calcula a fórmula", () => {
    expect(prioridade({ s: 5, f: 4, i: 3, c: 2, e: 2 })).toBe(60);
    expect(prioridade({ s: 5, f: 4, i: 3, c: 2, e: 4 })).toBe(30);
  });

  it("esforço zero ou fator negativo lança RangeError", () => {
    expect(() => prioridade({ s: 1, f: 1, i: 1, c: 1, e: 0 })).toThrow(RangeError);
    expect(() => prioridade({ s: -1, f: 1, i: 1, c: 1, e: 1 })).toThrow(RangeError);
  });
});
