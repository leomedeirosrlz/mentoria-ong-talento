// O aviso de trilha encerrada leva cada pessoa a uma página que ela abre: o
// jovem vai pra home dele mesmo quando o pedido nasceu de uma dupla.
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ notificar: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock("@/lib/notificar", () => ({ notificar: m.notificar }));
vi.mock("@/lib/jobs", () => ({ atualizarSnapshotDaAction: vi.fn() }));
vi.mock("@/lib/supabase/server", () => {
  const linhas: Record<string, unknown> = {
    solicitacoes_especialista: [
      { created_by: "jovem", dupla_dpp_id: "dpp" },
      { created_by: "mentor", dupla_dpp_id: "dpp" },
    ],
    duplas: {
      mentor_id: "esp",
      mentorado: { nome: "Bia", profile_id: "jovem" },
    },
    profiles: [],
  };
  const consulta = (tabela: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      single: async () => ({
        data: { id: "esp", role: "mentor_especialista", nome: "Helena" },
      }),
      maybeSingle: async () => ({ data: linhas[tabela] }),
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: linhas[tabela] }).then(ok),
    };
    return q;
  };
  return {
    createClient: async () => ({
      auth: { getClaims: async () => ({ data: { claims: { sub: "u" } } }) },
      from: consulta,
      rpc: async () => ({ error: null }),
    }),
  };
});

import { encerrarTrilhaEspecialista } from "@/lib/actions-encerramento";

describe("aviso de trilha encerrada", () => {
  it("o jovem vai pra home dele; o mentor, pra página da dupla", async () => {
    const form = new FormData();
    form.set("tipo", "concluida");
    form.set("motivo", "Sessões concluídas");
    form.set("devolutiva_pdm", "Seguiu bem nas três sessões.");
    expect(await encerrarTrilhaEspecialista("d", form)).toEqual({ ok: true });
    const avisos = m.notificar.mock.calls[0][1] as {
      profile_id: string;
      href: string;
    }[];
    const destino = Object.fromEntries(
      avisos.map((a) => [a.profile_id, a.href])
    );
    expect(destino.jovem).toBe("/jovem");
    expect(destino.mentor).toBe("/duplas/dpp");
  });
});
