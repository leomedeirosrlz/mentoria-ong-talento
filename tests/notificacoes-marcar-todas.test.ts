// marcarTodasNotificacoesLidas é a escrita da leitura automática do sino:
// na demo grava só o cookie da sessão (nenhuma escrita real) e fora dela o
// UPDATE fica preso ao profile da sessão e às não-lidas.

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  demoRole: vi.fn(),
  marcarDemoLidas: vi.fn(),
  from: vi.fn(),
  chamadas: [] as [string, ...unknown[]][],
}));

vi.mock("@/lib/demo/mode", async (orig) => ({
  ...(await orig<typeof import("@/lib/demo/mode")>()),
  demoRole: m.demoRole,
  demoAtivo: async () => !!(await m.demoRole()),
  marcarDemoLidas: m.marcarDemoLidas,
}));
vi.mock("@/lib/demo/data", () => ({
  getDemoData: () => ({
    notificacoes: {
      mentorado: [
        { id: "d1", lida_em: null },
        { id: "d2", lida_em: "2026-12-01T00:00:00Z" },
      ],
    },
  }),
}));
vi.mock("@/lib/sessao-action", () => ({
  me: async () => ({ me: { id: "perfil-1", role: "mentor_dpp" }, supabase: { from: m.from } }),
}));

import { marcarTodasNotificacoesLidas } from "@/lib/actions";

beforeEach(() => {
  vi.clearAllMocks();
  m.chamadas.length = 0;
  m.from.mockImplementation((tabela: string) => {
    m.chamadas.push(["from", tabela]);
    const q = {
      update: (v: unknown) => (m.chamadas.push(["update", v]), q),
      eq: (c: string, v: unknown) => (m.chamadas.push(["eq", c, v]), q),
      is: (c: string, v: unknown) => (m.chamadas.push(["is", c, v]), Promise.resolve({ error: null })),
    };
    return q;
  });
});

describe("marcarTodasNotificacoesLidas", () => {
  it("demo: só marca as não-lidas da persona no cookie, sem tocar no banco", async () => {
    m.demoRole.mockResolvedValue("mentorado");
    await expect(marcarTodasNotificacoesLidas()).resolves.toEqual({ ok: true });
    expect(m.marcarDemoLidas).toHaveBeenCalledWith(["d1"]);
    expect(m.from).not.toHaveBeenCalled();
  });

  it("real: UPDATE só das não-lidas do profile da sessão", async () => {
    m.demoRole.mockResolvedValue(null);
    await expect(marcarTodasNotificacoesLidas()).resolves.toEqual({ ok: true });
    expect(m.chamadas[0]).toEqual(["from", "notificacoes"]);
    expect(m.chamadas).toContainEqual(["eq", "profile_id", "perfil-1"]);
    expect(m.chamadas).toContainEqual(["is", "lida_em", null]);
    expect(m.marcarDemoLidas).not.toHaveBeenCalled();
  });
});
