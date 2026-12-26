// Envelope do /api/mcp com o catálogo de verdade: notificação, versão do
// protocolo e as dicas de leitura/escrita que o cliente usa pra decidir
// quando pedir aprovação. Só a fronteira (banco, sessão, limite) é falsa.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mcp/route";
import { IA_TOOL_CATALOGO, IA_TOOLS, type IaToolNome } from "@/lib/ia/tools";

const m = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ rpc: m.rpc })),
}));
vi.mock("@/lib/ia/impersonar", () => ({
  clientImpersonado: vi.fn(),
  clientComTokenUsuario: vi.fn(),
}));
vi.mock("@/lib/ia/rate-limit", () => ({ consumirLimiteIa: vi.fn() }));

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
