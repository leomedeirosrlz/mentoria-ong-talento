// Rota /api/push/disparo — o alvo do gatilho central da 0263. Prova: sem
// segredo no ambiente fica desligada (503), bearer errado é 401, corpo só
// aceita lista de uuids, e o envio relê as rows por id (nunca usa texto do
// corpo) depois da resposta.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  depois: [] as (() => Promise<void>)[],
  inIds: vi.fn(),
  leitura: vi.fn(),
  enviar: vi.fn(),
}));

vi.mock("next/server", async (orig) => {
  const real = await orig<typeof import("next/server")>();
  return { ...real, after: (fn: () => Promise<void>) => m.depois.push(fn) };
});
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (tabela: string) => {
      expect(tabela).toBe("notificacoes");
      return {
        select: () => ({
          in: (col: string, ids: string[]) => {
            m.inIds(col, ids);
            return Promise.resolve(m.leitura());
          },
        }),
      };
    },
  }),
}));
vi.mock("@/lib/push/enviar", () => ({ enviarPushDasNotificacoes: m.enviar }));

import { POST } from "@/app/api/push/disparo/route";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

function req(corpo: unknown, auth: string | null = "Bearer segredo-teste") {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) headers.authorization = auth;
  return new Request("http://localhost/api/push/disparo", {
    method: "POST",
    headers,
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

async function rodarDepois() {
  for (const fn of m.depois.splice(0)) await fn();
}

beforeEach(() => {
  vi.stubEnv("PUSH_DISPARO_SEGREDO", "segredo-teste");
  m.depois.length = 0;
  m.inIds.mockReset();
  m.leitura.mockReset().mockReturnValue({ data: [], error: null });
  m.enviar.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/push/disparo", () => {
  it("sem PUSH_DISPARO_SEGREDO responde 503 e não agenda nada", async () => {
    vi.stubEnv("PUSH_DISPARO_SEGREDO", "");
    const r = await POST(req({ ids: [ID1] }));
    expect(r.status).toBe(503);
    expect(m.depois).toHaveLength(0);
  });

  it("bearer ausente ou errado é 401", async () => {
    expect((await POST(req({ ids: [ID1] }, null))).status).toBe(401);
    expect((await POST(req({ ids: [ID1] }, "Bearer outro"))).status).toBe(401);
    expect((await POST(req({ ids: [ID1] }, "segredo-teste"))).status).toBe(401);
    expect(m.depois).toHaveLength(0);
  });

  it.each([
    ["JSON quebrado", "{"],
    ["sem ids", {}],
    ["lista vazia", { ids: [] }],
    ["id que não é uuid", { ids: ["abc"] }],
    ["id numérico", { ids: [1] }],
    ["mais de 500", { ids: Array.from({ length: 501 }, () => ID1) }],
  ])("corpo inválido (%s) é 400", async (_, corpo) => {
    const r = await POST(req(corpo));
    expect(r.status).toBe(400);
    expect(m.depois).toHaveLength(0);
  });

  it("aceita, responde 202 e só depois relê as rows por id e envia", async () => {
    const linhas = [
      { id: ID1, profile_id: "p1", tipo: "x", titulo: "Oi", corpo: null, href: "/a" },
    ];
    m.leitura.mockReturnValue({ data: linhas, error: null });
    const r = await POST(req({ ids: [ID1, ID2, ID1], titulo: "injetado" }));
    expect(r.status).toBe(202);
    expect(await r.json()).toEqual({ ok: true, recebidos: 2 });
    expect(m.enviar).not.toHaveBeenCalled();
    await rodarDepois();
    expect(m.inIds).toHaveBeenCalledWith("id", [ID1, ID2]);
    expect(m.enviar).toHaveBeenCalledWith(linhas);
  });

  it("falha na releitura não envia nem lança", async () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    m.leitura.mockReturnValue({ data: null, error: { code: "XX000" } });
    const r = await POST(req({ ids: [ID1] }));
    expect(r.status).toBe(202);
    await expect(rodarDepois()).resolves.toBeUndefined();
    expect(m.enviar).not.toHaveBeenCalled();
    erro.mockRestore();
  });
});
