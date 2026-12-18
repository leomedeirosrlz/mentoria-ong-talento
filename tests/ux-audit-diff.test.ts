// Diff baseline × depois: continuar só com melhoria objetiva e zero
// regressão; qualquer regressão ou nenhuma melhoria = parar. Célula
// sem par é sem-dado, nunca melhora/piora inventada.

import { describe, expect, it } from "vitest";
import {
  compararAuditorias,
  type AuditoriaUxResultado,
  type CelulaMatrizUx,
} from "@/lib/ux-audit/diff";

function celula(parcial: Partial<CelulaMatrizUx>): CelulaMatrizUx {
  return {
    viewport: 390,
    pointer: "coarse",
    theme: "light",
    estado: "inicial",
    ovX: 12,
    axeCriticalSerious: 4,
    smallTouchTargets: 6,
    filledCtasAboveFold: 1,
    consoleErrors: 2,
    screenshot: "390-coarse-light-inicial.png",
    ...parcial,
  };
}

function resultado(matriz: CelulaMatrizUx[], findings: unknown[] = []): AuditoriaUxResultado {
  return { commit: "abc1234", rota: "http://127.0.0.1:3099/jovem", matriz, findings };
}

describe("compararAuditorias", () => {
  it("melhoria em tudo, sem regressão → continuar", () => {
    const r = compararAuditorias(
      resultado([celula({})]),
      resultado([celula({ ovX: 0, axeCriticalSerious: 0, smallTouchTargets: 0, consoleErrors: 0 })])
    );
    expect(r.veredito).toBe("continuar");
    expect(r.totais.melhorias).toBe(4);
    expect(r.totais.regressoes).toBe(0);
    expect(r.motivos[0]).toContain("continuar");
  });

  it("uma regressão qualquer → parar, mesmo com outras melhorias", () => {
    const r = compararAuditorias(
      resultado([celula({ ovX: 0, consoleErrors: 0 })]),
      resultado([celula({ ovX: 30, consoleErrors: 0, axeCriticalSerious: 0 })])
    );
    expect(r.veredito).toBe("parar");
    expect(r.totais.regressoes).toBeGreaterThan(0);
    expect(r.motivos.join(" ")).toContain("regrediram");
  });

  it("nada mudou → parar por falta de melhoria objetiva", () => {
    const r = compararAuditorias(resultado([celula({})]), resultado([celula({})]));
    expect(r.veredito).toBe("parar");
    expect(r.totais.iguais).toBe(4);
    expect(r.motivos.join(" ")).toContain("Nenhuma melhoria");
  });

  it("célula só num lado é sem-dado (e sozinha não aprova o ciclo)", () => {
    const r = compararAuditorias(
      resultado([celula({}), celula({ viewport: 1440, pointer: "fine" })]),
      resultado([celula({ ovX: 0 })])
    );
    expect(r.totais.celulasSoNumLado).toBe(1);
    expect(r.totais.semDado).toBe(4);
    // a célula comparada melhorou 1 métrica e empatou 3 → continua
    expect(r.veredito).toBe("continuar");
  });

  it("filledCtasAboveFold é contexto: mudar só ele não conta como melhoria", () => {
    const r = compararAuditorias(
      resultado([celula({ filledCtasAboveFold: 1 })]),
      resultado([celula({ filledCtasAboveFold: 5 })])
    );
    expect(r.veredito).toBe("parar");
    expect(r.celulas[0].metricas.map((m) => m.metrica)).not.toContain("filledCtasAboveFold");
    expect(r.findings).toEqual({ antes: 0, depois: 0 });
  });

  it("delta assinado por métrica (depois − antes)", () => {
    const r = compararAuditorias(resultado([celula({ ovX: 12 })]), resultado([celula({ ovX: 2 })]));
    const ovX = r.celulas[0].metricas.find((m) => m.metrica === "ovX")!;
    expect(ovX).toMatchObject({ antes: 12, depois: 2, delta: -10, classe: "melhoria" });
  });
});
