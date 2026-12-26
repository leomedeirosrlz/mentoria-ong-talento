import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IA_TOOLS } from "@/lib/ia/tools";

// A RPC do passo grava a data sem olhar a agenda. A tela confere antes; aqui
// se prova que a conversa (chat e MCP) confere do mesmo jeito.

const PLANO = "11111111-1111-4111-8111-111111111111";
const args = {
  plano_id: PLANO,
  numero: 5,
  data_hora: "2027-01-12T19:00:00-03:00",
};

function rodar(cenario: {
  daDupla?: { numero: number; data_hora: string }[];
  deOutra?: unknown[];
  erroAgenda?: boolean;
}) {
  const rpcs: string[] = [];
  const supabase = {
    from(tabela: string) {
      const q: Record<string, unknown> = {};
      for (const f of ["select", "eq", "neq", "in"]) q[f] = () => q;
      q.maybeSingle = async () => ({ data: { dupla_id: "d1" }, error: null });
      q.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({
          data: tabela === "encontros" ? (cenario.daDupla ?? []) : [],
          error: cenario.erroAgenda ? { message: "fora" } : null,
        }).then(ok);
      return q;
    },
    rpc: async (fn: string) => {
      rpcs.push(fn);
      if (fn === "conflito_encontro")
        return { data: cenario.deOutra ?? [], error: null };
      return { data: { ok: true }, error: null };
    },
  } as unknown as SupabaseClient;
  const ctx = { supabase, papel: "mentor_dpp" } as never;
  return {
    rpcs,
    feito: IA_TOOLS.plano_aplicar_passo.run(args, ctx),
  };
}

describe("passo do plano pela conversa", () => {
  it("horário livre grava", async () => {
    const { feito, rpcs } = rodar({
      daDupla: [{ numero: 6, data_hora: "2027-01-12T20:00:00-03:00" }],
    });
    await expect(feito).resolves.toEqual({ ok: true });
    expect(rpcs).toContain("plano_aplicar_passo");
  });

  it("horário de outro encontro da dupla é recusado antes de gravar", async () => {
    const { feito, rpcs } = rodar({
      daDupla: [{ numero: 4, data_hora: "2027-01-12T18:30:00-03:00" }],
    });
    await expect(feito).rejects.toThrow(/já está o 4º encontro/);
    expect(rpcs).not.toContain("plano_aplicar_passo");
  });

  it("horário do jovem em outra dupla é recusado sem dizer qual", async () => {
    const { feito, rpcs } = rodar({
      deOutra: [{ numero: 2, data_hora: args.data_hora, trilha: "especialista" }],
    });
    await expect(feito).rejects.toThrow(/^Já existe outro encontro/);
    expect(rpcs).not.toContain("plano_aplicar_passo");
  });

  it("sem conseguir ler a agenda, não grava no escuro", async () => {
    const { feito, rpcs } = rodar({ erroAgenda: true });
    await expect(feito).rejects.toThrow(/conferir a agenda/);
    expect(rpcs).not.toContain("plano_aplicar_passo");
  });
});
