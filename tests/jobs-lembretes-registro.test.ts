import { beforeEach, describe, expect, it, vi } from "vitest";
import { rodarLembretesRegistro } from "@/lib/jobs-lembretes-registro";

const m = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: m.rpc }),
}));

describe("rodarLembretesRegistro — contrato TS do job (T034)", () => {
  beforeEach(() => {
    m.rpc.mockReset();
  });

  it("hoje chama a RPC com o instante real e agrega o retorno", async () => {
    m.rpc.mockResolvedValue({
      data: {
        avaliados: 3,
        enviados: 2,
        lembretes: [{ marco: "24h", n: 2 }],
      },
      error: null,
    });

    const antes = Date.now();
    const resultado = await rodarLembretesRegistro({
      hoje: "2025-10-16",
      confirm: false,
    });
    const depois = Date.now();

    expect(m.rpc).toHaveBeenCalledTimes(1);
    expect(m.rpc).toHaveBeenCalledWith(
      "processar_lembretes_registro",
      expect.objectContaining({ p_agora: expect.any(String) })
    );
    const pAgora = m.rpc.mock.calls[0][1].p_agora as string;
    const ms = Date.parse(pAgora);
    expect(ms).toBeGreaterThanOrEqual(antes - 1000);
    expect(ms).toBeLessThanOrEqual(depois + 1000);
    expect(resultado).toEqual({
      ok: true,
      dias: 1,
      avaliados: 3,
      enviados: 2,
      lembretes: [{ marco: "24h", n: 2 }],
    });
  });

  it("backfill usa meio-dia BRT por dia anterior e agrega todos os dias", async () => {
    m.rpc
      .mockResolvedValueOnce({
        data: { avaliados: 2, enviados: 1, lembretes: [{ marco: "24h", n: 1 }] },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { avaliados: 4, enviados: 2, lembretes: [{ marco: "72h", n: 2 }] },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { avaliados: 6, enviados: 3, lembretes: [{ marco: "24h", n: 3 }] },
        error: null,
      });

    const resultado = await rodarLembretesRegistro({
      hoje: "2025-10-16",
      desde: "2025-10-14",
      confirm: false,
    });

    expect(m.rpc).toHaveBeenCalledTimes(3);
    expect(m.rpc.mock.calls[0][1].p_agora).toBe("2025-10-14T12:00:00-03:00");
    expect(m.rpc.mock.calls[1][1].p_agora).toBe("2025-10-15T12:00:00-03:00");
    expect(m.rpc.mock.calls[2][1].p_agora).not.toBe("2025-10-16T12:00:00-03:00");
    expect(Date.parse(m.rpc.mock.calls[2][1].p_agora)).not.toBeNaN();
    expect(resultado).toMatchObject({
      ok: true,
      dias: 3,
      avaliados: 12,
      enviados: 6,
      lembretes: [
        { marco: "24h", n: 1 },
        { marco: "72h", n: 2 },
        { marco: "24h", n: 3 },
      ],
    });
  });

  it("erro de um dia é coletado sem abortar os dias seguintes", async () => {
    m.rpc
      .mockResolvedValueOnce({ data: null, error: { message: "rpc caiu" } })
      .mockResolvedValueOnce({ data: { avaliados: 5, enviados: 2 }, error: null })
      .mockResolvedValueOnce({ data: { avaliados: 7, enviados: 4 }, error: null });

    const resultado = await rodarLembretesRegistro({
      hoje: "2025-10-16",
      desde: "2025-10-14",
      confirm: false,
    });

    expect(m.rpc).toHaveBeenCalledTimes(3);
    expect(resultado).toMatchObject({
      ok: false,
      dias: 3,
      avaliados: 12,
      enviados: 6,
      erros: [{ dia: "2025-10-14", erro: "rpc caiu" }],
    });
  });
});
