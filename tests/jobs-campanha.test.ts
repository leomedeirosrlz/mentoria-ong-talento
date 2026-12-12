import { describe, expect, it, vi } from "vitest";
import type { ParticipanteJobCampanha } from "@/lib/jobs-campanha";
import {
  avaliacaoJovemElegivel,
  montarSnapshotD0,
  processarRodadaCampanha,
  type ItemCreditoJobCampanha,
} from "@/lib/jobs-campanha";

function participantes(qtd: number) {
  return Array.from({ length: qtd }, (_, i) => ({
    profile_id: `00000000-0000-4000-8000-${String(120000 + i).padStart(12, "0")}`,
    trilha: "mentor_com_dupla" as const,
  })).reverse();
}

function callbacksBase(log: { nome: string; args: unknown[] }[]) {
  return {
    creditosPorParticipante: (_p: ParticipanteJobCampanha): ItemCreditoJobCampanha[] => {
      void _p;
      return [];
    },
    creditarLote: vi.fn(async (itens: ItemCreditoJobCampanha[]) => {
      log.push({ nome: "lote", args: [itens] });
      return itens.length;
    }),
    travarPadrao: vi.fn(async (profileId: string, cutoff: string) => {
      log.push({ nome: "padrao", args: [profileId, cutoff] });
      return false;
    }),
    travarCompleto: vi.fn(async (profileId: string, cutoff: string) => {
      log.push({ nome: "completo", args: [profileId, cutoff] });
      return false;
    }),
    registrarConsolidacao: vi.fn(async (cutoff: string) => {
      log.push({ nome: "consolidacao", args: [cutoff] });
    }),
  };
}

describe("jobs da campanha 031", () => {
  it("usa o mesmo cutoff em travas e consolidação, processando por profile_id", async () => {
    const log: { nome: string; args: unknown[] }[] = [];
    const input = participantes(5);
    const cutoff = "2026-12-10T12:00:00.000Z";
    const r = await processarRodadaCampanha({
      participantes: input,
      avaliadoEm: cutoff,
      callbacks: callbacksBase(log),
    });
    expect(r.ok).toBe(true);
    const ordem = log.filter((x) => x.nome === "padrao").map((x) => String(x.args[0]));
    expect(ordem).toEqual([...ordem].sort());
    for (const x of log.filter((x) => ["padrao", "completo", "consolidacao"].includes(x.nome))) {
      expect(x.args.at(-1)).toBe(cutoff);
    }
    expect(log.at(-1)?.nome).toBe("consolidacao");
  });

  it("falha fail-fast: erro de RPC impede chamadas posteriores e consolidação", async () => {
    const log: { nome: string; args: unknown[] }[] = [];
    const cb = callbacksBase(log);
    cb.travarPadrao.mockImplementationOnce(async () => {
      throw new Error("token vencido");
    });
    const r = await processarRodadaCampanha({
      participantes: participantes(4),
      avaliadoEm: "2026-12-10T12:00:00.000Z",
      callbacks: cb,
    });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("token vencido");
    expect(cb.registrarConsolidacao).not.toHaveBeenCalled();
    expect(cb.travarPadrao).toHaveBeenCalledTimes(1);
  });

  it("agrupa créditos em batches determinísticos", async () => {
    const log: { nome: string; args: unknown[] }[] = [];
    const cb = callbacksBase(log);
    cb.creditosPorParticipante = (p: ParticipanteJobCampanha): ItemCreditoJobCampanha[] => [{
      profile_id: p.profile_id,
      chave: "base:termo",
      pontos: 30,
      origem: "derivado" as const,
      fato_em: "2026-12-10T12:00:00.000Z",
    }];
    const r = await processarRodadaCampanha({
      participantes: participantes(121),
      avaliadoEm: "2026-12-10T12:00:00.000Z",
      tamanhoBatch: 50,
      callbacks: cb,
    });
    expect(r.ok).toBe(true);
    expect(r.batches).toBe(3);
    expect(cb.creditarLote).toHaveBeenCalledTimes(3);
    const tamanhos = cb.creditarLote.mock.calls.map(([itens]) => itens.length);
    expect(tamanhos).toEqual([50, 50, 21]);
    const primeiroLote = cb.creditarLote.mock.calls[0][0].map((i) => i.profile_id);
    expect(primeiroLote).toEqual([...primeiroLote].sort());
  });

  it("benchmark sintético: 150 participantes (3,75x o pool de 40)", async () => {
    const inicio = performance.now();
    const log: { nome: string; args: unknown[] }[] = [];
    const r = await processarRodadaCampanha({
      participantes: participantes(150),
      avaliadoEm: "2026-12-10T12:00:00.000Z",
      callbacks: callbacksBase(log),
    });
    const durMs = performance.now() - inicio;
    console.info(`benchmark campanha_creditos sintético: ${durMs.toFixed(1)}ms para 150 participantes`);
    expect(r.ok).toBe(true);
    expect(r.participantes).toBe(150);
    expect(log.filter((x) => x.nome === "padrao")).toHaveLength(150);
    expect(durMs).toBeLessThan(5_000);
  });

  it("ignora avaliação de jovem fora da janela e usa a primeira dentro dela", () => {
    const janela = { inicio: "2026-12-05", fim: "2026-12-15" };
    const mapa = avaliacaoJovemElegivel(
      [
        { respondido_por_profile_id: "a", created_at: "2026-11-20T12:00:00Z" },
        { respondido_por_profile_id: "b", created_at: "2026-12-07T12:00:00Z" },
        { respondido_por_profile_id: "b", created_at: "2026-12-08T12:00:00Z" },
        { respondido_por_profile_id: "c", created_at: null },
      ],
      janela
    );
    expect(mapa.has("a")).toBe(false);
    expect(mapa.get("b")).toBe("2026-12-07T12:00:00Z");
    expect(mapa.has("c")).toBe(false);
  });

  it("monta snapshot D0 determinístico e sem números duplicados/cobertos", () => {
    const s = montarSnapshotD0({
      participantes: [{
        profileId: "p2",
        trilha: "mentor_com_dupla",
        estoque: [{ duplaId: "d1", numeros: [3, 1, 3, 2, 25, 0] }],
      }],
    });
    expect(s.participantes[0].estoque).toEqual([{ dupla_id: "d1", numeros: [1, 2, 3] }]);
  });
});
