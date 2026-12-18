// Rota /api/push/inscricao — auth, validação e dono. A fronteira do banco é
// mockada (a RLS real não roda aqui): o que se prova é que o dono sai da
// sessão e não do corpo, que endpoint de outra conta vira 409 e que nada
// funciona sem sessão.

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  demoRole: vi.fn(),
  getClaims: vi.fn(),
  perfil: vi.fn(),
  upsert: vi.fn(),
  upsertResult: vi.fn(),
  delEq: vi.fn(),
  delResult: vi.fn(),
  getResult: vi.fn(),
}));

vi.mock("@/lib/demo/mode", () => ({ demoRole: m.demoRole }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getClaims: m.getClaims },
    from: (tabela: string) => {
      if (tabela === "profiles") {
        const b = { select: () => b, eq: () => b, maybeSingle: m.perfil };
        return b;
      }
      // push_subscriptions
      return {
        upsert: (row: unknown, opts: unknown) => {
          m.upsert(row, opts);
          return { select: () => ({ single: m.upsertResult }) };
        },
        delete: () => {
          const b = {
            eq: (c: string, v: string) => {
              m.delEq(c, v);
              return b;
            },
            then: (r: (v: unknown) => void) => r(m.delResult()),
          };
          return b;
        },
        select: () => {
          const b = { eq: () => b, maybeSingle: m.getResult };
          return b;
        },
      };
    },
  })),
}));

import { DELETE, GET, POST } from "@/app/api/push/inscricao/route";

const P256 = "B" + "A".repeat(86);
const AUTH = "A".repeat(22);
const SUB = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: P256, auth: AUTH } };

function req(method: string, body?: unknown, url = "https://mentoria.realiza.vc/api/push/inscricao") {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (Linux; Android 14) Chrome/131.0" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  m.demoRole.mockResolvedValue(null);
  m.getClaims.mockResolvedValue({ data: { claims: { sub: "auth-1" } } });
  m.perfil.mockResolvedValue({ data: { id: "perfil-1" }, error: null });
  m.upsertResult.mockResolvedValue({ data: { id: "11111111-1111-4111-8111-111111111111" }, error: null });
  m.delResult.mockReturnValue({ error: null });
  m.getResult.mockResolvedValue({ data: null, error: null });
});

describe("POST /api/push/inscricao", () => {
  it("sem sessão: 401 e nada gravado (sem inscrição anônima)", async () => {
    m.getClaims.mockResolvedValue({ data: null });
    const r = await POST(req("POST", SUB));
    expect(r.status).toBe(401);
    expect(m.upsert).not.toHaveBeenCalled();
  });

  it("demo: 403", async () => {
    m.demoRole.mockResolvedValue("mentor");
    expect((await POST(req("POST", SUB))).status).toBe(403);
    expect(m.upsert).not.toHaveBeenCalled();
  });

  it("conta sem profile ativo: 403", async () => {
    m.perfil.mockResolvedValue({ data: null, error: null });
    expect((await POST(req("POST", SUB))).status).toBe(403);
  });

  it("corpo inválido: 400", async () => {
    expect((await POST(req("POST", { endpoint: "http://x" }))).status).toBe(400);
    expect(m.upsert).not.toHaveBeenCalled();
  });

  it("grava com o dono da SESSÃO (ignora user_id do corpo), upsert por endpoint e cookie do id", async () => {
    const r = await POST(req("POST", { ...SUB, user_id: "perfil-de-outro" }));
    expect(r.status).toBe(200);
    expect(m.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "perfil-1",
        endpoint: SUB.endpoint,
        p256dh: P256,
        auth: AUTH,
        user_agent: "Chrome · Android",
      }),
      { onConflict: "endpoint" }
    );
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("push_inscricao=11111111-1111-4111-8111-111111111111");
    expect(cookie.toLowerCase()).toContain("httponly");
  });

  it("endpoint de outra conta (RLS barra o update do upsert): 409, não sobrescreve", async () => {
    m.upsertResult.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "new row violates row-level security policy" },
    });
    const r = await POST(req("POST", SUB));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toContain("outra conta");
  });

  it("erro inesperado do banco: 500 com copy pt-BR, sem vazar mensagem", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.upsertResult.mockResolvedValue({ data: null, error: { code: "XX000", message: "pooler caiu" } });
    const r = await POST(req("POST", SUB));
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("pooler");
    log.mockRestore();
  });
});

describe("DELETE /api/push/inscricao", () => {
  it("remove só a linha do próprio dono e limpa o cookie", async () => {
    const r = await DELETE(req("DELETE", { endpoint: SUB.endpoint }));
    expect(r.status).toBe(204);
    expect(m.delEq).toHaveBeenCalledWith("endpoint", SUB.endpoint);
    expect(m.delEq).toHaveBeenCalledWith("user_id", "perfil-1");
    expect(r.headers.get("set-cookie") ?? "").toContain("push_inscricao=;");
  });

  it("sem sessão: 401; sem endpoint: 400", async () => {
    m.getClaims.mockResolvedValue({ data: null });
    expect((await DELETE(req("DELETE", { endpoint: SUB.endpoint }))).status).toBe(401);
    m.getClaims.mockResolvedValue({ data: { claims: { sub: "auth-1" } } });
    expect((await DELETE(req("DELETE", {}))).status).toBe(400);
    expect(m.delEq).not.toHaveBeenCalled();
  });
});

describe("GET /api/push/inscricao", () => {
  it("diz se o endpoint está inscrito PARA ESTA CONTA", async () => {
    m.getResult.mockResolvedValue({ data: { id: "x" }, error: null });
    const r = await GET(req("GET", undefined, `https://mentoria.realiza.vc/api/push/inscricao?endpoint=${encodeURIComponent(SUB.endpoint)}`));
    expect(await r.json()).toEqual({ inscrita: true });
    m.getResult.mockResolvedValue({ data: null, error: null });
    const r2 = await GET(req("GET", undefined, `https://mentoria.realiza.vc/api/push/inscricao?endpoint=x`));
    expect(await r2.json()).toEqual({ inscrita: false });
  });
});
