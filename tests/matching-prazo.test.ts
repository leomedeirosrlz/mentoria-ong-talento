import { afterEach, expect, it, vi } from "vitest";
import { sincronizarMatchingPerfilPessoa } from "@/lib/ia/matching";

const m = vi.hoisted(() => ({ upsert: vi.fn(), hash: "", vetor: false }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (tabela: string) => {
      const q = {
        select: () => q, eq: () => q, upsert: m.upsert,
        maybeSingle: () => ({ data: tabela === "profiles"
          ? { ativo: true, role: "mentor_dpp", bio: "Tecnologia" } : { doc_hash: m.hash } }),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/ia/embed", () => ({ embedConfigurado: () => m.vetor, embedQuery: async () => null }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("timeout do fetch deixa a linha pendente; só finaliza com temas e vetor quando necessário", async () => {
  vi.stubEnv("IA_API_BASE", "https://exemplo.test");
  vi.stubEnv("IA_MODEL", "teste");
  const prazo = vi.spyOn(AbortSignal, "timeout");
  const fetch = vi.fn().mockImplementationOnce((_url, { signal }) =>
    new Promise((_, rejeita) => signal.addEventListener("abort", () => rejeita(signal.reason))));
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.upsert.mockImplementation((row) => { m.hash = row.doc_hash; return {}; });
  const inicio = performance.now();
  await sincronizarMatchingPerfilPessoa("id");
  expect(performance.now() - inicio).toBeLessThan(8_500);
  expect(prazo).toHaveBeenCalledWith(expect.closeTo(8_000, -2));
  expect(m.upsert).toHaveBeenLastCalledWith(expect.objectContaining({ doc_hash: "" }), expect.anything());
  fetch.mockImplementation(() => Response.json({ choices: [{ message: { content: '["tecnologia"]' } }] }));
  m.vetor = true;
  await sincronizarMatchingPerfilPessoa("id", 15_000);
  expect(prazo).toHaveBeenCalledWith(expect.closeTo(15_000, -2));
  expect(m.hash).toBe("");
  m.vetor = false;
  await sincronizarMatchingPerfilPessoa("id");
  expect(m.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
    doc_hash: expect.stringMatching(/^[a-f0-9]{64}$/), temas: ["tecnologia"],
  }), expect.anything());
}, 12_000);
