import { describe, expect, it } from "vitest";
import { numerosRegularizadosDaDupla } from "@/lib/ciclo";
import {
  aplicarOverlayOperacional,
  estadoKitMentorOperacional,
  overlayOperacionalMap,
  progressoKitCompletoJovemDeCoberturas,
} from "@/lib/queries-campanha";

const baseAdulta = {
  acessoOnboarding: true,
  termoAssinado: true,
  perfilCompleto: true,
};

describe("overlay operacional x efeito de kit pós-D0", () => {
  it("o mesmo número coberto após o D0 entra no overlay, não move o kit do mentor e conta na regra régua dinâmica do jovem só pelo helper de campanha", () => {
    const overlay = overlayOperacionalMap([
      {
        dupla_id: "dupla-sucessora",
        numeros: [7],
        d0_em: "2026-12-01T03:00:00.000Z",
      },
    ]);
    const [dupla] = aplicarOverlayOperacional(
      [{ id: "dupla-sucessora", regularizacao: null }],
      overlay
    );

    expect(numerosRegularizadosDaDupla(dupla).has(7)).toBe(true);
    expect(dupla.regularizacao).toEqual({ numeros: [7], anulada_em: null });
    expect(dupla.regularizacao).not.toHaveProperty("resumo");
    expect(dupla.regularizacao).not.toHaveProperty("combinado");

    const fatosMentor = {
      trilha: "mentor_com_dupla" as const,
      base: baseAdulta,
      estoque: { s0: 3, resolvidosAtual: 2, maiorResolvidos: 2 },
      temDividaAtual: false,
    };
    const kitAntes = estadoKitMentorOperacional(fatosMentor);
    // Mesmo que uma integração futura tente acoplar o número da cobertura ao
    // objeto de fatos, a fronteira adulta não tem parâmetro para consumi-lo.
    const fatosComCoberturaPosD0 = {
      ...fatosMentor,
      numerosRematchComEfeitoKit: [7],
    };
    const kitDepois = estadoKitMentorOperacional(fatosComCoberturaPosD0);
    expect(kitDepois).toEqual(kitAntes);
    expect(kitDepois.requisitos.find((r) => r.chave === "estoque:zerado")?.cumprido).toBe(false);

    const semEfeitoKit = progressoKitCompletoJovemDeCoberturas({
      esperados: 17,
      numerosRealizados: [1, 2, 3, 4],
      numerosRegularizadosOperacionais: [5, 6],
      numerosRematchComEfeitoKit: [],
    });
    const comEfeitoKit = progressoKitCompletoJovemDeCoberturas({
      esperados: 17,
      numerosRealizados: [1, 2, 3, 4],
      numerosRegularizadosOperacionais: [5, 6],
      numerosRematchComEfeitoKit: [7],
    });
    expect(semEfeitoKit.totalQuitados).toBe(6);
    expect(comEfeitoKit.totalQuitados).toBe(7);
    expect(comEfeitoKit.regularizadosElegiveis).toBe(3);
  });
});
