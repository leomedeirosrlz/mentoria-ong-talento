import { describe, expect, it } from "vitest";
import { acoesEntregaDisponiveis, adicionar72h, estadoConquista } from "@/lib/campanha-operacional";

describe("view-model operacional da campanha", () => {
  it("habilita entrega só quando liberada, pendente e com prévia elegível", () => {
    expect(acoesEntregaDisponiveis({
      entregaLiberada: true,
      participante: { kitPrevisto: "padrao", entregaStatus: "pendente", kitCompletoEm: null, rebaixadoEm: null },
    })).toMatchObject({ registrar: true, desbloquear: false });
    expect(acoesEntregaDisponiveis({
      entregaLiberada: false,
      participante: { kitPrevisto: "padrao", entregaStatus: "pendente", kitCompletoEm: null, rebaixadoEm: null },
    }).registrar).toBe(false);
  });

  it("separa ajuste, desbloqueio e rebaixamento", () => {
    expect(acoesEntregaDisponiveis({
      entregaLiberada: true,
      participante: { kitPrevisto: null, entregaStatus: "bloqueada", kitCompletoEm: "x", rebaixadoEm: null },
    })).toMatchObject({ desbloquear: true, rebaixar: true, reverterRebaixamento: false });
    expect(acoesEntregaDisponiveis({
      entregaLiberada: true,
      participante: { kitPrevisto: null, entregaStatus: "ajuste_operacional", kitCompletoEm: "x", rebaixadoEm: "y" },
    })).toMatchObject({ encerrarAjuste: true, reverterRebaixamento: true });
  });

  it("marca contestação pendente antes da trava", () => {
    expect(estadoConquista({
      kitCompletoEm: null,
      kitCompletoVia: null,
      kitPadraoEm: null,
      contestadoEm: "2026-12-01T00:00:00Z",
      contestacaoDesfecho: null,
      pendenteDesde: "2026-12-01T00:00:00Z",
    })).toBe("Em revisão");
  });

  it("soma 72 horas preservando ISO", () => {
    expect(adicionar72h("2026-12-01T10:00:00.000Z")).toBe("2026-12-04T10:00:00.000Z");
  });
});
