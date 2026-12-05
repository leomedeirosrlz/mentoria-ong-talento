import { describe, expect, it } from "vitest";
import { acoesEntregaDisponiveis, adicionar72h, agruparCoberturasVivas, estadoConquista, estadoRevisaoRegularizacao, janelaContestacaoAberta, type CoberturaRematchLinha } from "@/lib/campanha-operacional";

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

  it("janela de contestação fecha exatamente em 72h da âncora", () => {
    expect(janelaContestacaoAberta("2026-12-01T10:00:00.000Z", new Date("2026-12-04T09:59:59.000Z"))).toBe(true);
    expect(janelaContestacaoAberta("2026-12-01T10:00:00.000Z", new Date("2026-12-04T10:00:00.000Z"))).toBe(false);
    expect(janelaContestacaoAberta(null, new Date())).toBe(false);
  });

  it("classifica a fila de revisão por participante, não só pelo mentor", () => {
    const base = { emCampanha: true, pendenteDesde: null, kitCompletoEm: null,
      contestadoEm: null, contestadoPorNome: null, contestadoMotivo: null,
      contestacaoDesfecho: null, desfechoEm: null, desfechoPorNome: null, desfechoMotivo: null };
    const mentor = { ...base, profileId: "m", nome: "Ana", papel: "mentor" as const };
    const jovemPendente = { ...base, profileId: "j", nome: "Bia", papel: "jovem" as const, contestadoEm: "2026-12-02T00:00:00Z" };
    expect(estadoRevisaoRegularizacao({ participantesDupla: [mentor, jovemPendente] })).toBe("pendente");
    expect(estadoRevisaoRegularizacao({ participantesDupla: [mentor, { ...jovemPendente, contestacaoDesfecho: "rejeitada" }] })).toBe("resolvida");
    expect(estadoRevisaoRegularizacao({ participantesDupla: [mentor] })).toBe("sem_contestacao");
  });

  it("agrupa coberturas vivas por lote e ignora revogadas", () => {
    const linha = (id: string, numero: number, extra: Partial<CoberturaRematchLinha> = {}): CoberturaRematchLinha => ({
      id, campanha_id: "camp", origem_anistia_id: "a1", dupla_origem_id: "d1", dupla_id: "d2",
      numero, motivo: "lote", aprovado_por: "coord", aprovado_em: "2026-12-03T00:00:00Z",
      revogado_em: null, revogado_por: null, revogado_motivo: null, ...extra,
    });
    const grupos = agruparCoberturasVivas(
      [linha("c1", 2), linha("c2", 1), linha("c3", 3, { revogado_em: "2026-12-04T00:00:00Z" }), linha("c4", 5, { origem_anistia_id: "a2", aprovado_em: "2026-12-02T00:00:00Z" })],
      (id) => `dupla-${id}`,
      (id) => `perfil-${id}`,
    );
    expect(grupos).toHaveLength(2);
    const principal = grupos[0]!;
    expect(principal.coberturaIds).toEqual(["c1", "c2"]);
    expect(principal.numeros).toEqual([1, 2]);
    expect(principal.duplaSucessoraRotulo).toBe("dupla-d2");
    expect(principal.aprovadoPorNome).toBe("perfil-coord");
    expect(grupos[1]!.coberturaIds).toEqual(["c4"]);
  });
});
