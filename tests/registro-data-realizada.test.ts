// Data em que aconteceu (caso Bianca/Leila): o encontro remarcado para um
// dia e realizado em outro gravava realizado_em = data_hora agendada. O
// RegistroForm passa a informar a data real e o salvarRegistro usa a
// informada no flip pra realizado e na sessão combinada (quando), com
// validação de futuro/piso; ausente, o fallback atual fica intacto.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { salvarRegistro } from "@/lib/actions";
import { mkDupla } from "./helpers";

const m = vi.hoisted(() => ({
  from: vi.fn(), rpc: vi.fn(), adminFrom: vi.fn(), snapshot: vi.fn(),
  updates: [] as { tabela: string; row: Record<string, unknown> }[],
}));
vi.mock("@/lib/sessao-action", () => ({
  me: async () => ({ me: { id: "mentor", nome: "Mentor", role: "mentor_dpp" }, supabase: { from: m.from, rpc: m.rpc } }),
}));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: m.adminFrom, rpc: m.snapshot }),
}));
vi.mock(import("next/cache"), async (original) => ({ ...await original(), revalidatePath: vi.fn() }));
vi.mock("resend", () => ({ Resend: class { batch = vi.fn(); } }));

type EncDb = {
  dupla_id: string; numero: number; status: string;
  data_hora: string | null; realizado_em: string | null;
  sessao_id: string | null; duracao_min: number | null;
};

const ENC_PADRAO: EncDb = {
  dupla_id: "dupla", numero: 5, status: "agendado",
  // agendado/remarcado para 16/12 (10h em São Paulo)
  data_hora: "2026-12-16T13:00:00.000Z", realizado_em: null,
  sessao_id: null, duracao_min: null,
};

function montar(encDb: EncDb) {
  m.updates.length = 0;
  m.from.mockImplementation((tabela: string) => {
    const q: Record<string, unknown> = {
      eq: () => q, filter: () => q, neq: () => q, order: () => q, limit: () => q, in: () => q,
      update: (row: Record<string, unknown>) => { m.updates.push({ tabela, row }); return q; },
      insert: () => q,
      delete: () => q,
      select: () => q,
      maybeSingle: async () => ({ data: null }),
      single: async () => ({
        data: tabela === "duplas"
          ? { status: "ativa", trilha: "dpp", cronograma_id: "cron", iniciada_em: "2026-01-01" }
          : tabela === "registros" ? { id: "reg" } : encDb,
      }),
    };
    (q as { data: { id: string }[] }).data = [{ id: "enc" }];
    return q;
  });
  m.adminFrom.mockImplementation(() => {
    const q = { select: () => q, eq: () => q, order: () => ({ data: [] }),
      maybeSingle: () => ({ data: mkDupla({ id: "dupla" }) }) };
    return q;
  });
  m.snapshot.mockResolvedValue({});
  m.rpc.mockResolvedValue({});
}

function formulario(extra: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries({
    encontro_id: "enc", dupla_id: "dupla", tema: "Tema do encontro", avaliacao: "boa",
    ...extra,
  })) form.set(k, v);
  return form;
}

/** payload do flip pra realizado no encontro postado */
function flipRealizado() {
  return m.updates.find((u) => u.tabela === "encontros" && u.row.status === "realizado")?.row;
}

beforeEach(() => {
  montar(ENC_PADRAO);
});

describe("salvarRegistro — data em que aconteceu", () => {
  it("data informada divergente grava realizado_em informado no flip", async () => {
    // realizado em 17/12 às 10h (horário de São Paulo, como vem do input)
    const res = await salvarRegistro(formulario({ data_realizada: "2026-12-17T10:00" }));
    expect(res).toMatchObject({ ok: true });
    expect(flipRealizado()?.realizado_em).toBe("2026-12-17T13:00:00.000Z");
  });

  it("sem o campo, mantém o comportamento atual (realizado_em ?? data_hora)", async () => {
    const res = await salvarRegistro(formulario());
    expect(res).toMatchObject({ ok: true });
    expect(flipRealizado()?.realizado_em).toBe(ENC_PADRAO.data_hora);
  });

  it("sem o campo, preserva um realizado_em já gravado", async () => {
    montar({ ...ENC_PADRAO, status: "realizado", realizado_em: "2026-12-15T13:00:00.000Z" });
    const res = await salvarRegistro(formulario());
    expect(res).toMatchObject({ ok: true });
    expect(flipRealizado()?.realizado_em).toBe("2026-12-15T13:00:00.000Z");
  });

  it("data futura é rejeitada antes de qualquer escrita", async () => {
    const res = await salvarRegistro(formulario({ data_realizada: "2999-01-01T10:00" }));
    expect(res.error).toContain("futuro");
    expect(m.updates).toEqual([]);
  });

  it("data antes do início da mentoria é rejeitada (piso do retroativo)", async () => {
    const res = await salvarRegistro(formulario({ data_realizada: "2025-12-01T10:00" }));
    expect(res.error).toContain("antes do início da mentoria");
    expect(m.updates).toEqual([]);
  });

  it("data inválida é rejeitada com erro claro", async () => {
    const res = await salvarRegistro(formulario({ data_realizada: "ontem" }));
    expect(res.error).toContain("Confira a data");
    expect(m.updates).toEqual([]);
  });
});

describe("contrato do campo no RegistroForm", () => {
  const form = readFileSync(join(process.cwd(), "src/components/registro-form.tsx"), "utf8");
  const actions = readFileSync(join(process.cwd(), "src/lib/actions.ts"), "utf8");

  it("o form expõe o datetime-local data_realizada só no registro novo", () => {
    expect(form).toContain('name="data_realizada"');
    expect(form).toContain('type="datetime-local"');
    expect(form).toContain("Data em que aconteceu");
    expect(form).toContain("{!registro && (");
  });

  it("a action usa a data informada com precedência sobre o fallback", () => {
    expect(actions).toContain("dataRealizada?.toISOString() ??");
    expect(actions).toContain('formData.get("data_realizada")');
  });
});
