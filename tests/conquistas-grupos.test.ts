import { describe, expect, it } from "vitest";
import {
  agruparConquistas,
  grupoDaConquista,
  GRUPOS_CONQUISTA,
} from "@/lib/conquistas-grupos";
import type { Conquista, ConquistaFutura } from "@/lib/conquistas";

const peca = (chave: string, familia?: string) =>
  ({ chave, titulo: chave, familia }) as unknown as Conquista;
const futura = (chave: string, familia?: string) =>
  ({ chave, titulo: chave, familia }) as unknown as ConquistaFutura;

const CHAVES = {
  encontros: [
    "marco:primeiro",
    "marco:completo",
    "conta:horas-2",
    "conta:presenca-1",
    "conta:especialista",
  ],
  avaliacoes: [
    "conta:avaliacoes",
    "conta:avaliacoes-3",
    "inst:roda_inicial",
    "inst:roda_formal",
    "inst:avaliacao_360",
  ],
  plano: [
    "inst:visao",
    "inst:metas",
    "inst:pdm",
    "pdm:metas-1",
    "pdm:submetas-2",
    "conta:combinados-4",
  ],
  participacao: ["perfil:completo-1", "doc:termo-1", "familia-nova:alguma-1"],
};

describe("grupos de conquistas do perfil do jovem", () => {
  it("cada peça cai no grupo dela; o que ninguém mapeou vai para Participação", () => {
    for (const [grupo, chaves] of Object.entries(CHAVES))
      for (const chave of chaves)
        expect(grupoDaConquista(chave), chave).toBe(grupo);
  });

  it("nenhuma peça some nem se repete entre os grupos", () => {
    const todas = Object.values(CHAVES).flat();
    const grupos = agruparConquistas(
      todas.filter((_, i) => i % 2 === 0).map((c) => peca(c)),
      todas.filter((_, i) => i % 2 === 1).map((c) => futura(c))
    );
    const saiu = grupos.flatMap((g) => [...g.ganhas, ...g.faltam]).map((p) => p.chave);
    expect(saiu.sort()).toEqual([...todas].sort());
    expect(grupos.length).toBeLessThanOrEqual(GRUPOS_CONQUISTA.length);
  });

  it("o próximo degrau de família já ganha não vira silhueta", () => {
    const [g] = agruparConquistas(
      [peca("conta:avaliacoes-1", "avaliacoes")],
      [futura("conta:avaliacoes-2", "avaliacoes"), futura("inst:avaliacao_360")]
    );
    expect(g.faltam.map((f) => f.chave)).toEqual(["inst:avaliacao_360"]);
  });

  it("grupo sem peça nenhuma não aparece", () => {
    expect(agruparConquistas([peca("marco:primeiro")], []).map((g) => g.id)).toEqual([
      "encontros",
    ]);
  });
});
