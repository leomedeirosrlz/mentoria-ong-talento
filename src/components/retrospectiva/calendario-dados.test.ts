import { describe, expect, it } from "vitest";
import {
  VOO_DA_FOLHA,
  cronogramaFolhas,
  duracaoTempoJuntosMs,
  estadoDaFolha,
  mesesEntre,
  normalizarMesesCalendario,
  normalizarDatasCalendario,
  parsearDataCalendario,
} from "./calendario-dados";

describe("folhas do tempo juntos", () => {
  it("normaliza datas dinâmicas arbitrárias sem supor dia ou cadência fixa", () => {
    const datas = normalizarDatasCalendario([
      "2026-02-03",
      "2026-02-19T18:45:00Z",
      "2026-03-07",
      "2025-12-31",
      "invalida",
    ]);

    expect(datas).toHaveLength(4);
    expect(datas[0]).toMatchObject({
      dia: "03",
      mesCurto: "FEV",
      ano: "2026",
      rotuloTopo: "FEV · 2026",
    });
    expect(datas[1]).toMatchObject({
      dia: "19",
      mesCurto: "FEV",
      ano: "2026",
    });
    expect(datas[2]).toMatchObject({
      dia: "07",
      mesCurto: "MAR",
      ano: "2026",
    });
    expect(datas[3]).toMatchObject({
      dia: "31",
      mesCurto: "DEZ",
      ano: "2025",
    });
    expect(parsearDataCalendario("2026-99-99")).toBeNull();
  });

  it("monta o cronograma das folhas sem passar de 3,2 s, de 1 a 24 meses", () => {
    for (const n of [1, 2, 5, 9, 12, 24]) {
      const c = cronogramaFolhas(n);
      expect(c.duracaoMs).toBeGreaterThanOrEqual(1100);
      expect(c.duracaoMs).toBeLessThanOrEqual(3200);
      expect(c.pousoMs).toBe(600 + c.duracaoMs);
      expect(c.alvo).toBe(n > 1 ? n - 2 + VOO_DA_FOLHA : 0);
    }
    expect(cronogramaFolhas(2).duracaoMs).toBeLessThan(
      cronogramaFolhas(9).duracaoMs,
    );
  });

  it("solta as folhas na ordem, deixa a última no lugar e é determinística", () => {
    const n = 9;
    const { alvo } = cronogramaFolhas(n);
    const inicio = Array.from({ length: n }, (_, i) => estadoDaFolha(i, n, 0));
    expect(inicio[0]).toMatchObject({ visivel: true, opacidade: 1 });
    expect(inicio[0].x).toBeCloseTo(0, 6);
    expect(inicio.filter((e) => e.visivel)).toHaveLength(4);
    // Meio da primeira: a folha 0 voa; a 1 ainda está na pilha.
    const meio = estadoDaFolha(0, n, VOO_DA_FOLHA / 2);
    expect(meio.visivel).toBe(true);
    expect(Math.abs(meio.x)).toBeGreaterThan(0);
    expect(estadoDaFolha(1, n, 0.5).x).toBeCloseTo(0, 6);
    expect(estadoDaFolha(0, n, VOO_DA_FOLHA / 2)).toEqual(meio);
    // No pouso só a última aparece, parada.
    const fim = Array.from({ length: n }, (_, i) => estadoDaFolha(i, n, alvo));
    expect(fim.map((e) => e.visivel)).toEqual([
      ...Array(n - 1).fill(false),
      true,
    ]);
    expect(fim[n - 1].x).toBeCloseTo(0, 6);
    expect(fim[n - 1].opacidade).toBe(1);
    // Mês único: nada voa.
    expect(estadoDaFolha(0, 1, 0).visivel).toBe(true);
    expect(estadoDaFolha(0, 1, 5).opacidade).toBe(1);
  });

  it("a duração da cena fecha 1,8 s depois do pouso", () => {
    expect(duracaoTempoJuntosMs("2026-02-12", "2026-10-29")).toBe(
      cronogramaFolhas(9).pousoMs + 1800,
    );
    expect(duracaoTempoJuntosMs("2026-02-12", "2026-02-20")).toBeGreaterThanOrEqual(4800);
    expect(duracaoTempoJuntosMs("2025-01-01", "2026-12-01")).toBeLessThan(8000);
  });

  it("folheia mês a mês, inclusive os meses sem encontro", () => {
    const meses = mesesEntre("2026-02-12", "2026-10-29");
    expect(meses).toHaveLength(9);
    const folhas = normalizarMesesCalendario(meses);
    expect(folhas[0]).toMatchObject({ dia: "FEV", rotuloTopo: "2026" });
    expect(folhas.at(-1)?.dia).toBe("OUT");
    expect(mesesEntre("2025-12-01", "2026-01-31")).toHaveLength(2);
  });

  it("dá ritmo de leitura mais calmo no desktop sem alterar o mobile", () => {
    const mobileFolhas = cronogramaFolhas(3);
    const desktopFolhas = cronogramaFolhas(3, true);
    expect(mobileFolhas.duracaoMs).toBe(1600);
    expect(desktopFolhas.duracaoMs).toBe(2740);
    expect(desktopFolhas.pousoMs).toBe(600 + desktopFolhas.duracaoMs);
    expect(duracaoTempoJuntosMs("2026-10-08", "2026-12-17")).toBe(4800);
    expect(duracaoTempoJuntosMs("2026-10-08", "2026-12-17", true)).toBe(7000);
    expect(cronogramaFolhas(9, true).duracaoMs).toBe(4400);
    expect(duracaoTempoJuntosMs("2026-02-12", "2026-10-29", true)).toBe(8600);
  });
});
