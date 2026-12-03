import { expect, it, vi } from "vitest";
import { importPessoas } from "@/lib/actions-importacao";
import { parseCsv } from "@/lib/importar";

const m = vi.hoisted(() => ({ after: vi.fn(), sync: vi.fn(), from: vi.fn() }));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock("@/lib/sessao-action", () => ({
  me: async () => ({ me: { role: "coordenacao" }, supabase: { from: m.from } }),
}));
vi.mock("@/lib/ia/matching", () => ({ sincronizarMatchingPerfilPessoa: m.sync }));

it("devolve os 500 cadastros antes do matching e processa o lote em série", async () => {
  const ids = Array.from({ length: 500 }, (_, i) => ({ id: `${i}`, role: "mentor_dpp" }));
  const linhas = parseCsv(["nome,email", ...ids.map(({ id }) => `Nome ${id},p${id}@exemplo.test`)].join("\n")).linhas;
  m.from.mockImplementation((tabela) => ({
    select: () => ({ data: [] }),
    insert: () => tabela === "profiles" ? { select: () => ({ data: ids }) } : {},
  }));
  const primeiro = Promise.withResolvers<void>();
  m.sync.mockReturnValueOnce(primeiro.promise);
  expect(await importPessoas(linhas)).toMatchObject({ ok: true, criados: 500 });
  expect(m.sync).not.toHaveBeenCalled();
  expect(m.after).toHaveBeenCalledTimes(1);
  const trabalho = m.after.mock.calls[0][0]();
  expect(m.sync.mock.calls).toEqual([["0", 15_000]]);
  primeiro.resolve();
  await trabalho;
  expect(m.sync).toHaveBeenCalledTimes(500);
});
