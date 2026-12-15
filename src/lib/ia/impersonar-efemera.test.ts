import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  let seq = 0;
  const signOut = vi.fn(async () => ({
    data: null,
    error: null,
  }));
  const generateLink = vi.fn(async () => {
    seq += 1;
    return {
      data: { properties: { hashed_token: `hash-${seq}` } },
      error: null,
    };
  });
  const verifyOtp = vi.fn(async () => {
    seq += 1;
    return {
      data: {
        session: {
          access_token: `access-${seq}`,
          refresh_token: `refresh-${seq}`,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    };
  });
  const getUserById = vi.fn(async () => ({
    data: { user: { email: "pessoa@exemplo.test" } },
    error: null,
  }));
  const setSession = vi.fn(async () => ({ data: {}, error: null }));
  const createClient = vi.fn((url: string, key: string, opts?: unknown) => {
    if (key === "service-role-test") {
      return {
        auth: { admin: { getUserById, generateLink, signOut } },
      };
    }
    const headers = (opts as { global?: { headers?: unknown } } | undefined)
      ?.global?.headers as Record<string, string> | undefined;
    return {
      __headers: headers,
      auth: {
        verifyOtp,
        setSession,
        refreshSession: vi.fn(async () => ({ data: {}, error: null })),
      },
    };
  });
  return { createClient, getUserById, generateLink, verifyOtp, signOut, setSession };
});

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { comSessaoEfemera } from "./impersonar";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://staging.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");
  mocks.signOut.mockResolvedValue({ data: null, error: null });
  mocks.generateLink.mockImplementation(async () => ({
    data: { properties: { hashed_token: "hash-x" } },
    error: null,
  }));
});

describe("comSessaoEfemera", () => {
  it("duas chamadas ao mesmo usuário mintam sessões distintas, sem cache", async () => {
    const clientes: unknown[] = [];
    const r1 = await comSessaoEfemera("user-1", async (c) => {
      clientes.push(c);
      return "um";
    });
    const r2 = await comSessaoEfemera("user-1", async (c) => {
      clientes.push(c);
      return "dois";
    });
    expect(r1).toBe("um");
    expect(r2).toBe("dois");
    // cada chamada passou pelo mint completo — nada de reaproveitar sessão
    expect(mocks.generateLink).toHaveBeenCalledTimes(2);
    expect(mocks.verifyOtp).toHaveBeenCalledTimes(2);
    expect(clientes[0]).not.toBe(clientes[1]);
    // e cada sessão foi revogada ao fim do escopo, com o token dela
    expect(mocks.signOut).toHaveBeenCalledTimes(2);
    const tokens = mocks.signOut.mock.calls.map((c) => (c as unknown[])[0]);
    expect(new Set(tokens).size).toBe(2);
    expect(mocks.signOut).toHaveBeenCalledWith(tokens[0], "local");
    expect(mocks.signOut).toHaveBeenCalledWith(tokens[1], "local");
    // a sessão mintada é registrada no cliente antes de fn — sem isso o
    // getClaims() sem argumento dos loaders volta null e a carga zera
    expect(mocks.setSession).toHaveBeenCalledTimes(2);
    const pares = mocks.setSession.mock.calls.map((c) => (c as unknown[])[0] as { access_token: string; refresh_token: string });
    expect(pares[0].access_token).toBe(tokens[0]);
    expect(pares[0].refresh_token).toContain("refresh-");
    expect(pares[1].access_token).toBe(tokens[1]);
  });

  it("mint falhou: fail-closed sem chamar fn e sem revogar nada", async () => {
    mocks.generateLink.mockResolvedValue({
      data: null,
      error: { message: "boom" },
    } as never);
    const fn = vi.fn(async () => "nunca");
    await expect(comSessaoEfemera("user-1", fn)).rejects.toThrow(
      "sessao_efemera: mint falhou",
    );
    expect(fn).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("erro de fn propaga mas a sessão ainda é revogada no finally", async () => {
    await expect(
      comSessaoEfemera("user-1", async () => {
        throw new Error("carga quebrou");
      }),
    ).rejects.toThrow("carga quebrou");
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(mocks.signOut).toHaveBeenCalledWith(
      expect.stringContaining("access-"),
      "local",
    );
  });

  it("falha na revogação não mascara o resultado de fn", async () => {
    mocks.signOut.mockResolvedValue({
      data: null,
      error: { message: "logout indisponível" },
    } as never);
    await expect(
      comSessaoEfemera("user-1", async () => "valor"),
    ).resolves.toBe("valor");
  });
});
