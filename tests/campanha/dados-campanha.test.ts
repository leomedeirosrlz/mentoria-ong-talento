import { describe, expect, it } from "vitest";
import { marcoInferidoDoLedger, superficiesDe } from "@/lib/dados-campanha";

/** Partes puras do adaptador de dados reais da campanha: flags de superfície
 *  e a marca alta monotônica inferida do ledger. */
describe("superficiesDe", () => {
  it("configuração aprovada liga as três superfícies", () => {
    expect(
      superficiesDe({ superficies: { equipe: true, jovem: true, estudio3d: true } })
    ).toEqual({ equipe: true, jovem: true, estudio3d: true });
  });

  it("ausente ou malformado mantém o padrão ligado", () => {
    expect(superficiesDe({ superficies: null })).toEqual({
      equipe: true,
      jovem: true,
      estudio3d: true,
    });
    expect(superficiesDe({ superficies: {} })).toEqual({
      equipe: true,
      jovem: true,
      estudio3d: true,
    });
  });

  it("kill switch por superfície desliga somente a chave marcada", () => {
    expect(superficiesDe({ superficies: { jovem: false } }).jovem).toBe(false);
    expect(superficiesDe({ superficies: { jovem: false } }).equipe).toBe(true);
    expect(superficiesDe({ superficies: { estudio3d: false } }).estudio3d).toBe(false);
    expect(superficiesDe({ superficies: { equipe: false } }).equipe).toBe(false);
  });
});

describe("marcoInferidoDoLedger", () => {
  it("s0 zero nunca infere resolvidos", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:zero"]), 0)).toBe(0);
  });

  it("marco de quitação total infere o estoque inteiro", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:zero"]), 8)).toBe(8);
  });

  it("marco percentual infere o mínimo inteiro daquele marco", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:75"]), 8)).toBe(6);
    expect(marcoInferidoDoLedger(new Set(["regularizacao:25"]), 5)).toBe(2);
  });

  it("o maior marco presente vence os menores", () => {
    expect(
      marcoInferidoDoLedger(new Set(["regularizacao:25", "regularizacao:100"]), 8)
    ).toBe(8);
  });

  it("primeiro resolvido infere ao menos um", () => {
    expect(marcoInferidoDoLedger(new Set(["regularizacao:primeiro"]), 8)).toBe(1);
  });

  it("ledger sem marcos de regularização não infere nada", () => {
    expect(marcoInferidoDoLedger(new Set(["base:termo", "habito:x"]), 8)).toBe(0);
  });
});
