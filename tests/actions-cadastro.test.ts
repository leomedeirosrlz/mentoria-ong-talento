import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Endereco } from "@/lib/types";

const estado = vi.hoisted(() => ({
  demo: false,
  papelDemo: null as string | null,
  role: "mentor_dpp" as string | null,
  sub: "user-1" as string | null,
  rpcError: null as { message: string; code?: string } | null,
  rpcData: null as unknown,
  chamadas: [] as { nome: string; args: unknown }[],
  revalidado: [] as unknown[][],
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn((...args: unknown[]) => estado.revalidado.push(args)),
}));

vi.mock("@/lib/demo/mode", () => ({
  demoAtivo: vi.fn(async () => estado.demo),
  demoRole: vi.fn(async () => estado.papelDemo),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getClaims: async () => ({
        data: estado.sub ? { claims: { sub: estado.sub } } : null,
      }),
    },
    from: (tabela: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: tabela === "profiles" && estado.sub
              ? { id: "p1", role: estado.role, ativo: true }
              : null,
          }),
        }),
      }),
    }),
    rpc: async (nome: string, args?: unknown) => {
      estado.chamadas.push({ nome, args });
      return { data: estado.rpcData, error: estado.rpcError };
    },
  })),
}));

function formEndereco(extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set("logradouro", "Rua Augusta");
  f.set("numero", "2210");
  f.set("bairro", "Consolação");
  f.set("cidade", "São Paulo");
  f.set("uf", "SP");
  f.set("cep", "01412-100");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

beforeEach(() => {
  estado.demo = false;
  estado.papelDemo = null;
  estado.role = "mentor_dpp";
  estado.sub = "user-1";
  estado.rpcError = null;
  estado.rpcData = null;
  estado.chamadas = [];
  estado.revalidado = [];
});

describe("salvarMeuEnderecoCivil", () => {
  it("despacha adulto para profile_set_endereco_civil", async () => {
    estado.rpcData = { logradouro: "Rua Augusta" };
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    const r = await salvarMeuEnderecoCivil(formEndereco());
    expect(r).toEqual({ ok: true, endereco: { logradouro: "Rua Augusta" } });
    expect(estado.chamadas[0]?.nome).toBe("profile_set_endereco_civil");
    expect((estado.chamadas[0]?.args as { p_endereco: Endereco }).p_endereco.cep).toBe("01412100");
    expect(estado.revalidado).toEqual([["/", "layout"]]);
  });

  it("despacha jovem para jovem_set_endereco_civil", async () => {
    estado.role = "mentorado";
    estado.rpcData = { cidade: "São Paulo" };
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    const r = await salvarMeuEnderecoCivil(formEndereco());
    expect(r).toEqual({ ok: true, endereco: { cidade: "São Paulo" } });
    expect(estado.chamadas[0]?.nome).toBe("jovem_set_endereco_civil");
    expect(estado.revalidado).toEqual([["/jovem"], ["/jovem/perfil"]]);
  });

  it("aceita endereço estrangeiro sem CEP brasileiro", async () => {
    estado.rpcData = { cidade: "Toronto, Canadá" };
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    const r = await salvarMeuEnderecoCivil(formEndereco({
      sem_cep_br: "on", logradouro: "250 Bloor St W", cidade: "Toronto, Canadá", uf: "", cep: "",
    }));
    expect("ok" in r && r.ok).toBe(true);
    const enviado = (estado.chamadas[0]?.args as { p_endereco: Endereco }).p_endereco;
    expect(enviado).toMatchObject({ sem_cep_br: true, uf: null, cep: null });
  });

  it("retorna erro de parse sem chamar RPC", async () => {
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    const r = await salvarMeuEnderecoCivil(new FormData());
    expect(r).toMatchObject({ error: expect.stringContaining("Endereço incompleto") });
    expect(estado.chamadas).toEqual([]);
  });

  it("bloqueia escrita no modo demo", async () => {
    estado.demo = true;
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    expect(await salvarMeuEnderecoCivil(formEndereco())).toEqual({
      error: "Modo demonstração. Nada é gravado de verdade.",
    });
    expect(estado.chamadas).toEqual([]);
  });

  it("mapeia erro da RPC para pt-BR", async () => {
    estado.rpcError = { message: "row-level security violated", code: "42501" };
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    expect(await salvarMeuEnderecoCivil(formEndereco())).toEqual({
      error: "Você não tem permissão para essa ação.",
    });
  });

  it("recusa sessão expirada", async () => {
    estado.sub = null;
    const { salvarMeuEnderecoCivil } = await import("@/lib/actions-cadastro");
    expect(await salvarMeuEnderecoCivil(formEndereco())).toEqual({
      error: "Sessão expirada. Entre de novo.",
    });
  });
});

describe("confirmarMeuCadastro", () => {
  it("confirma adulto e revalida o layout", async () => {
    estado.rpcData = "2026-01-02T03:04:05Z";
    const { confirmarMeuCadastro } = await import("@/lib/actions-cadastro");
    expect(await confirmarMeuCadastro()).toEqual({ ok: true, confirmadoEm: "2026-01-02T03:04:05Z" });
    expect(estado.chamadas).toEqual([{ nome: "confirmar_meu_cadastro", args: undefined }]);
    expect(estado.revalidado).toEqual([["/", "layout"]]);
  });

  it("bloqueia confirmação no modo demo", async () => {
    estado.demo = true;
    const { confirmarMeuCadastro } = await import("@/lib/actions-cadastro");
    expect(await confirmarMeuCadastro()).toEqual({ error: "Modo demonstração. Nada é gravado de verdade." });
  });
});

describe("queries de endereço civil", () => {
  it("getMeuEnderecoCivil lê a RPC adulta", async () => {
    estado.rpcData = { cidade: "São Paulo", uf: "SP" };
    vi.resetModules();
    const { getMeuEnderecoCivil } = await import("@/lib/queries-cadastro");
    expect(await getMeuEnderecoCivil()).toEqual({ cidade: "São Paulo", uf: "SP" });
    expect(estado.chamadas).toEqual([{ nome: "meu_endereco_civil", args: undefined }]);
  });

  it("getJovemMeuEnderecoCivil lê a RPC do jovem", async () => {
    estado.rpcData = { cidade: "Toronto", sem_cep_br: true };
    vi.resetModules();
    const { getJovemMeuEnderecoCivil } = await import("@/lib/queries-cadastro");
    expect(await getJovemMeuEnderecoCivil()).toEqual({ cidade: "Toronto", sem_cep_br: true });
    expect(estado.chamadas).toEqual([{ nome: "jovem_meu_endereco_civil", args: undefined }]);
  });

  it("modo demo usa fixture adulta sem RPC", async () => {
    estado.papelDemo = "mentor_dpp";
    vi.resetModules();
    const { getMeuEnderecoCivil } = await import("@/lib/queries-cadastro");
    expect(await getMeuEnderecoCivil()).toMatchObject({ logradouro: "Rua Augusta", cidade: "São Paulo" });
    expect(estado.chamadas).toEqual([]);
  });

  it("demoMeuEnderecoCivil devolve null para jovem sem endereço civil", async () => {
    const { demoMeuEnderecoCivil } = await import("@/lib/demo/queries");
    expect(demoMeuEnderecoCivil("mentorado")).toBeNull();
  });
});
