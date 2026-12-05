import { expect, it, vi } from "vitest";
import { salvarRegistro } from "@/lib/actions";
import { mkDupla } from "./helpers";

const m = vi.hoisted(() => ({
  from: vi.fn(), rpc: vi.fn(), snapshot: vi.fn(), adminFrom: vi.fn(), batch: vi.fn(),
}));
vi.mock("@/lib/sessao-action", () => ({
  me: async () => ({ me: { id: "mentor", nome: "Mentor", role: "mentor_dpp" }, supabase: { from: m.from, rpc: m.rpc } }),
}));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: m.adminFrom, rpc: m.snapshot }),
}));
vi.mock(import("next/cache"), async (original) => ({ ...await original(), revalidatePath: vi.fn() }));
vi.mock("resend", () => ({ Resend: class { batch = { send: m.batch }; } }));

it("registro com apoio grava um snapshot e retorna mesmo com batch.send travado", async () => {
  vi.useFakeTimers();
  vi.stubEnv("RESEND_API_KEY", "teste");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const insere = vi.fn();
    m.from.mockImplementation((tabela) => {
      const q = {
        eq: () => q, filter: () => q, neq: () => q, update: () => q,
        insert: (row: unknown) => { insere(row); return q; },
        select: () => q, maybeSingle: () => ({ data: null }),
        single: () => ({ data: tabela === "duplas" ? { status: "ativa" } :
          tabela === "registros" ? { id: "reg" } : { dupla_id: "dupla", numero: 1, status: "realizado" } }),
        data: [{ id: "enc" }],
      };
      return q;
    });
    m.adminFrom.mockImplementation(() => {
      const q = { select: () => q, eq: () => q, order: () => ({ data: [] }),
        maybeSingle: () => ({ data: mkDupla({ id: "dupla" }) }) };
      return q;
    });
    m.rpc.mockImplementation((nome) => nome === "chamado_do_registro"
      ? { data: { id: "ch", destinatarios: [{ email: "coord@exemplo.test" }] } } : {});
    m.snapshot.mockResolvedValue({});
    m.batch.mockReturnValue(new Promise(() => {}));
    const form = new FormData();
    for (const [k, v] of Object.entries({ encontro_id: "enc", dupla_id: "dupla", tema: "Tema", precisa_apoio: "on" }))
      form.set(k, v);
    const resposta = salvarRegistro(form);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(resposta).resolves.toMatchObject({ ok: true });
    expect(insere).toHaveBeenCalledWith(expect.objectContaining({ precisa_apoio: true }));
    expect(m.batch).toHaveBeenCalledTimes(1);
    expect(m.snapshot.mock.calls).toEqual([["gravar_saude_snapshots", expect.anything()]]);
    expect(m.rpc).toHaveBeenCalledWith("registrar_email_chamado",
      expect.objectContaining({ p_enviados: 0, p_falhas: ["coord@exemplo.test"] }));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("timeout"));
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    log.mockRestore();
  }
});
