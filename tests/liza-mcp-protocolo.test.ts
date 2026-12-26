// Envelope do /api/mcp com o catálogo de verdade: notificação, versão do
// protocolo e as dicas de leitura/escrita que o cliente usa pra decidir
// quando pedir aprovação. Só a fronteira (banco, sessão, limite) é falsa.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mcp/route";
import { IA_TOOL_CATALOGO, IA_TOOLS, type IaToolNome } from "@/lib/ia/tools";

const m = vi.hoisted(() => ({ rpc: vi.fn(), exec: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ rpc: m.rpc })),
}));
vi.mock("@/lib/ia/impersonar", () => ({
  clientImpersonado: vi.fn(async () => ({ rpc: m.exec })),
  clientComTokenUsuario: vi.fn(),
}));
vi.mock("@/lib/ia/rate-limit", () => ({
  consumirLimiteIa: vi.fn(async () => ({ permitido: true, requestId: "r1" })),
}));

const pedir = (corpo: Record<string, unknown>) =>
  POST(
    new Request("http://app.test/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer rlz_mcp_" + "a".repeat(48),
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...corpo }),
    })
  );

/** Escritas que só acrescentam. Escrita na mão de propósito: uma ferramenta
 *  que troca ou apaga não pode entrar aqui sem alguém olhar. */
const SO_ACRESCENTAM = [
  "abrir_chamado",
  "acrescentar_info_chamado",
  "comentar_chamado",
  "criar_combinado",
  "emitir_link_instrumento",
  "intervencao_sugerir",
  "jovem_pedir_especialista",
  "publicar_atualizacao_chamado",
  "registrar_interacao",
];

beforeEach(() => {
  m.rpc.mockResolvedValue({
    data: [
      {
        profile_id: "p",
        user_id: "u",
        papel: "coordenacao",
        papeis: ["coordenacao", "supervisor", "mentor_dpp", "mentor_especialista", "mentorado"],
      },
    ],
    error: null,
  });
});

describe("/api/mcp — protocolo", () => {
  it.each(["notifications/initialized", "notifications/cancelled"])(
    "%s responde 202 sem corpo",
    async (method) => {
      const res = await pedir({ method });
      expect(res.status).toBe(202);
      expect(await res.text()).toBe("");
    }
  );

  it.each([
    ["2025-03-26", "2025-03-26"],
    ["2025-06-18", "2025-06-18"],
    ["2025-11-25", "2025-11-25"],
    ["2099-01-01", "2025-11-25"],
    ["2024-11-05", "2025-11-25"],
    [undefined, "2025-11-25"],
  ])("pedido %s recebe a versão %s", async (pedida, devolvida) => {
    const res = await pedir({ id: 1, method: "initialize", params: { protocolVersion: pedida } });
    expect((await res.json()).result.protocolVersion).toBe(devolvida);
  });

  it("tools/list marca leitura, escrita e o que altera o que já existe", async () => {
    const res = await pedir({ id: 1, method: "tools/list" });
    const tools = (await res.json()).result.tools as {
      name: string;
      annotations: { readOnlyHint: boolean; destructiveHint: boolean };
    }[];
    expect(tools).toHaveLength(IA_TOOL_CATALOGO.length);
    for (const t of tools) {
      const escreve = (IA_TOOLS[t.name as IaToolNome] as { escreve?: boolean }).escreve === true;
      expect(t.annotations.readOnlyHint, t.name).toBe(!escreve);
      expect(t.annotations.destructiveHint, t.name).toBe(
        escreve && !SO_ACRESCENTAM.includes(t.name)
      );
    }
  });
});

describe("/api/mcp — segundo passo das escritas", () => {
  it("tools/list anuncia confirmacao_id opcional só nas tools que escrevem", async () => {
    const res = await pedir({ id: 1, method: "tools/list" });
    const tools = (await res.json()).result.tools as {
      name: string;
      inputSchema: {
        properties?: Record<string, { type?: string; format?: string }>;
        required?: string[];
      };
    }[];
    for (const t of tools) {
      const escreve = (IA_TOOLS[t.name as IaToolNome] as { escreve?: boolean }).escreve === true;
      const campo = t.inputSchema.properties?.confirmacao_id;
      if (escreve) {
        expect(campo, t.name).toMatchObject({ type: "string", format: "uuid" });
        expect(t.inputSchema.required ?? [], t.name).not.toContain("confirmacao_id");
      } else {
        expect(campo, t.name).toBeUndefined();
      }
    }
  });

  it("tools/call separa o campo antes de validar os argumentos", async () => {
    const cid = "99999999-8888-4777-8666-555555555555";
    const chamado = "11111111-2222-4333-8444-555555555555";
    m.exec.mockResolvedValue({ data: null, error: null });
    const res = await pedir({
      id: 1,
      method: "tools/call",
      params: { name: "assumir_chamado", arguments: { chamado_id: chamado, confirmacao_id: cid } },
    });
    expect((await res.json()).result.content[0].text).toContain("Confirmação inválida");
    expect(m.exec).toHaveBeenCalledWith("ia_confirmacao_consumir", {
      p_id: cid,
      p_tool: "assumir_chamado",
      p_args: { chamado_id: chamado },
    });
  });
});
