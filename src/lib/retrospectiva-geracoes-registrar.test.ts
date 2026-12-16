import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  recente: vi.fn(),
}));

vi.mock("./supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("./supabase/admin", () => ({
  createAdminClient: () => {
    const consulta = {
      select: () => consulta,
      eq: () => consulta,
      order: () => consulta,
      limit: () => consulta,
      maybeSingle: mocks.recente,
    };
    return { rpc: mocks.rpc, from: () => consulta };
  },
}));

import {
  MOTIVO_REGENERACAO,
  registrarGeracaoBatch,
} from "./retrospectiva-geracoes";

const ENTRADA = {
  leitor: "p-1",
  papel: "jovem",
  edicaoKey: "2026",
  fontesHash: "h1",
  fatos: {},
  montagem: {},
  geradoEm: "2026-12-16T00:00:00Z",
};

function forcouNa(chamada: number) {
  return mocks.rpc.mock.calls[chamada]?.[1]?.p_forcar;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("registrarGeracaoBatch", () => {
  it("sem forçar, fatos iguais numa edição aprovada não criam versão", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: null });
    mocks.recente.mockResolvedValueOnce({
      data: { estado: "revisada", motivo_rejeicao: null },
      error: null,
    });
    await expect(registrarGeracaoBatch()(ENTRADA)).resolves.toEqual({ id: null });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(forcouNa(0)).toBe(false);
  });

  it("rejeição comum continua valendo enquanto os fatos não mudam", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: null });
    mocks.recente.mockResolvedValueOnce({
      data: { estado: "rejeitada", motivo_rejeicao: "Texto confuso no fecho." },
      error: null,
    });
    await expect(registrarGeracaoBatch()(ENTRADA)).resolves.toEqual({ id: null });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it("regeneração pedida na fila refaz a edição mesmo com os mesmos fatos", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: "ger-2", error: null });
    mocks.recente.mockResolvedValueOnce({
      data: { estado: "rejeitada", motivo_rejeicao: MOTIVO_REGENERACAO },
      error: null,
    });
    await expect(registrarGeracaoBatch()(ENTRADA)).resolves.toEqual({ id: "ger-2" });
    expect(forcouNa(0)).toBe(false);
    expect(forcouNa(1)).toBe(true);
  });

  it("regenerar todas força direto e não consulta a versão anterior", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: "ger-3", error: null });
    await expect(
      registrarGeracaoBatch({ forcar: true })(ENTRADA),
    ).resolves.toEqual({ id: "ger-3" });
    expect(forcouNa(0)).toBe(true);
    expect(mocks.recente).not.toHaveBeenCalled();
  });

  it("erro da RPC volta como erro, sem segunda tentativa", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "falhou" } });
    await expect(registrarGeracaoBatch()(ENTRADA)).resolves.toEqual({ erro: "falhou" });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});
