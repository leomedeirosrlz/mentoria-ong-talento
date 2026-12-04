import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  updates: [] as { tabela: string; patch: Record<string, unknown> }[],
}));

vi.mock("next/cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/cache")>();
  return {
    ...actual,
    revalidatePath: vi.fn(),
    updateTag: vi.fn(),
  };
});
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/demo/mode", async () => {
  const actual = await vi.importActual<typeof import("@/lib/demo/mode")>("@/lib/demo/mode");
  return { ...actual, demoAtivo: vi.fn(async () => false) };
});
vi.mock("@/lib/ia/matching", () => ({
  removerMatchingPerfil: vi.fn(async () => undefined),
  sincronizarMatchingPerfilMentorado: vi.fn(async () => undefined),
  sincronizarMatchingPerfilPessoa: vi.fn(async () => undefined),
}));

function tabelaMock(tabela: string) {
  const atual = tabela === "profiles"
    ? {
        user_id: null,
        role: "mentor_dpp",
        email: "adulto@teste.local",
        dados_civis: null,
        consent_lgpd_em: null,
        profile_papeis: [{ papel: "mentor_dpp" }],
      }
    : tabela === "mentorados"
      ? { email: null, profile_id: null }
      : null;
  return {
    select: () => ({
      eq: () => ({
        single: async () => ({ data: atual, error: null }),
      }),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: () => ({
        select: async () => {
          estado.updates.push({ tabela, patch });
          return { data: [{ id: "alvo" }], error: null };
        },
      }),
    }),
  };
}

const supabaseMock = {
  auth: { getClaims: async () => ({ data: { claims: { sub: "coord-auth" } } }) },
  from: (tabela: string) => tabelaMock(tabela),
  rpc: async () => ({ data: true, error: null }),
  storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) },
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => supabaseMock),
}));

vi.mock("@/lib/sessao-action", () => ({
  me: vi.fn(async () => ({
    supabase: supabaseMock,
    me: { id: "coord", role: "coordenacao", nome: "Coord", papeis: ["coordenacao"] },
  })),
}));

function formAdmin(prefix: "civis_" | "resp_", exterior = true) {
  const f = new FormData();
  f.set("nome", "Pessoa Teste");
  f.set("whatsapp", "(11) 99999-9999");
  f.set("cidade", "São Paulo");
  f.set("uf", "SP");
  f.set(`${prefix}rg`, "123");
  if (exterior) {
    f.set(`${prefix}sem_cep_br`, "1");
    f.set(`${prefix}logradouro`, "250 Bloor St W");
    f.set(`${prefix}complemento`, "Apt 402, M8X 0B2");
    f.set(`${prefix}cidade`, "Toronto, Canadá");
  } else {
    f.set(`${prefix}logradouro`, "Rua Vergueiro");
    f.set(`${prefix}numero`, "1200");
    f.set(`${prefix}bairro`, "Liberdade");
    f.set(`${prefix}cep`, "01504-001");
  }
  return f;
}

beforeEach(() => {
  estado.updates = [];
});

describe("parseCivis via actions admin — exterior", () => {
  it("updatePessoa preserva sem_cep_br e a caixa do endereço adulto", async () => {
    const { updatePessoa } = await import("@/lib/actions");
    const r = await updatePessoa("p1", formAdmin("civis_"));

    expect(r).toMatchObject({ ok: true });
    const patch = estado.updates.find((u) => u.tabela === "profiles")?.patch;
    const civis = patch?.dados_civis as { endereco: Record<string, unknown> };
    expect(civis.endereco).toMatchObject({
      sem_cep_br: true,
      logradouro: "250 Bloor St W",
      complemento: "Apt 402, M8X 0B2",
      cidade: "Toronto, Canadá",
      uf: null,
      cep: null,
    });
  });

  it("updateMentorado preserva sem_cep_br na ficha jovem", async () => {
    const { updateMentorado } = await import("@/lib/actions");
    const r = await updateMentorado("m1", formAdmin("civis_"));

    expect(r).toMatchObject({ ok: true });
    const patch = estado.updates.find((u) => u.tabela === "mentorados")?.patch;
    const civis = patch?.dados_civis as { endereco: Record<string, unknown> };
    expect(civis.endereco).toMatchObject({
      sem_cep_br: true,
      logradouro: "250 Bloor St W",
      cidade: "Toronto, Canadá",
      uf: null,
      cep: null,
    });
  });

  it("modo BR mantém normalização histórica de nome próprio, UF e CEP", async () => {
    const { updatePessoa } = await import("@/lib/actions");
    const f = formAdmin("civis_", false);
    f.set("civis_logradouro", "rua vergueiro");
    f.set("cidade", "são paulo");
    f.set("uf", "sp");
    const r = await updatePessoa("p1", f);

    expect(r).toMatchObject({ ok: true });
    const patch = estado.updates.find((u) => u.tabela === "profiles")?.patch;
    const civis = patch?.dados_civis as { endereco: Record<string, unknown> };
    expect(civis.endereco).toMatchObject({
      logradouro: "Rua Vergueiro",
      cidade: "São Paulo",
      uf: "SP",
      cep: "01504001",
    });
    expect(civis.endereco.sem_cep_br).toBeUndefined();
  });
});
