// Auth do /api/mcp — o ponto mais frágil de auth do app: a rota fica
// FORA do proxy (o middleware só protege páginas), então o Bearer PAT
// é a única rede de segurança. O contrato travado aqui:
//   · sem Authorization → 401 com a mensagem do protocolo (nunca o
//     catálogo vaza num 200 silencioso);
//   · PAT inválido/revogado (RPC sem linha) → 401;
//   · perfil sem papel no programa → 403 antes de executar qualquer
//     tool — e sem reservar slot de rate-limit (chamada negada não
//     queima a cota do dono);
//   · papeis[] manda; o papel primário é só fallback — um PAT híbrido
//     não herda poder do `papel` quando `papeis` veio preenchido;
//   · o Bearer OAuth (JWT) compartilha os mesmos gates: 401 com
//     WWW-Authenticate (invalid_token só com token recusado), inativo
//     → 401, sem papel → 403, e a execução roda com o próprio token
//     (clientComTokenUsuario), nunca com o impersonado do PAT.
// O service client e a execução ficam mockados na fronteira: o que se
// prova é o GATE da rota, não a RPC ia_mcp_autorizar (essa é e2e).
// PAPEIS_MCP é importado real — o spec também trava a lista contra a
// união AppRole: os 5 papéis do programa, sem extra e sem duplicata.

import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { POST } from "@/app/api/mcp/route";
import { PAPEIS_MCP } from "@/lib/ia/mcp-papeis";

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  executarTool: vi.fn(),
  clientImpersonado: vi.fn(),
  clientComTokenUsuario: vi.fn(),
  consumirLimiteIa: vi.fn(),
  // caminho OAuth: getClaims valida o JWT; profiles/profile_papeis
  // resolvem perfil e vínculos pela service client (só autentica)
  getClaims: vi.fn(),
  perfil: vi.fn(),
  vinculos: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    rpc: m.rpc,
    auth: { getClaims: m.getClaims },
    from: (tabela: string) =>
      tabela === "profiles"
        ? { select: () => ({ eq: () => ({ maybeSingle: m.perfil }) }) }
        : { select: () => ({ eq: () => m.vinculos() }) },
  })),
}));
vi.mock("@/lib/ia/tools", () => ({
  ESCRITAS_DOMINIO: new Set<string>(),
  executarTool: m.executarTool,
  IA_TOOL_CATALOGO: [
    {
      nome: "leitura_coord",
      descricao: "só coordenação",
      schema: z.object({}),
      anotacoes: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      roles: ["coordenacao"],
    },
    {
      nome: "leitura_jovem",
      descricao: "só mentorado",
      schema: z.object({}),
      anotacoes: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      roles: ["mentorado"],
    },
    {
      nome: "leitura_geral",
      descricao: "qualquer papel",
      schema: z.object({}),
      anotacoes: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      roles: [
        "coordenacao",
        "supervisor",
        "mentor_dpp",
        "mentor_especialista",
        "mentorado",
      ],
    },
  ],
}));
vi.mock("@/lib/ia/impersonar", () => ({
  clientImpersonado: m.clientImpersonado,
  clientComTokenUsuario: m.clientComTokenUsuario,
}));
vi.mock("@/lib/ia/rate-limit", () => ({
  consumirLimiteIa: m.consumirLimiteIa,
}));

const TOKEN = "rlz_mcp_" + "a".repeat(48);
const JWT = "eyJhbGciOiJIUzI1NiJ9.payload.sig";

function req(
  body: unknown = { jsonrpc: "2.0", id: 1, method: "initialize" },
  auth: string | null = `Bearer ${TOKEN}`,
  extras: Record<string, string> = {}
) {
  return new Request("http://app.test/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(auth ? { authorization: auth } : {}),
      ...extras,
    },
    body: JSON.stringify(body),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Dono do PAT com os papéis que a RPC autorizou. */
function autorizado(papel: string | null, papeis: string[] | null) {
  m.rpc.mockResolvedValue({
    data: [
      { profile_id: "prof-1", user_id: "user-1", papel, papeis },
    ],
    error: null,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  m.clientImpersonado.mockResolvedValue({ impersonado: true });
  m.clientComTokenUsuario.mockReturnValue({ comTokenUsuario: true });
  m.consumirLimiteIa.mockResolvedValue({
    permitido: true,
    requestId: "req-1",
  });
  // OAuth recusado por padrão — cada caso liga o que precisa
  m.getClaims.mockResolvedValue({
    data: null,
    error: new Error("invalid JWT"),
  });
  m.perfil.mockResolvedValue({ data: null, error: null });
  m.vinculos.mockResolvedValue({ data: [], error: null });
});

describe("/api/mcp — Bearer PAT", () => {
  it("sem Authorization devolve 401 com a mensagem do protocolo", async () => {
    const res = await POST(req(undefined, null));
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("Bearer"),
    });
    // WWW-Authenticate de desafio puro (sem token apresentado): aponta
    // pros metadados do recurso, sem error=invalid_token
    const www = res.headers.get("www-authenticate") ?? "";
    expect(www).toContain("resource_metadata=");
    expect(www).toContain(".well-known/oauth-protected-resource");
    expect(www).not.toContain("invalid_token");
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("atrás de proxy, o 401 aponta o resource_metadata pra origem pública — nunca pro host interno", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    const res = await POST(
      req(undefined, null, {
        host: "localhost:3099",
        "x-forwarded-host": "mentoria.realiza.vc",
        "x-forwarded-proto": "https",
      })
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate") ?? "").toContain(
      'resource_metadata="https://mentoria.realiza.vc/.well-known/oauth-protected-resource"'
    );
  });

  it("com NEXT_PUBLIC_SITE_URL, o 401 usa a origem canônica do deploy", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://mentoria.realiza.vc");
    const res = await POST(req(undefined, null));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate") ?? "").toContain(
      'resource_metadata="https://mentoria.realiza.vc/.well-known/oauth-protected-resource"'
    );
  });

  it.each(["", "Bearer", "Basic abc", "Bearer   "])(
    "header malformado (%j) também é 401",
    async (auth) => {
      const res = await POST(req(undefined, auth));
      expect(res.status).toBe(401);
      expect(m.rpc).not.toHaveBeenCalled();
    }
  );

  it.each([[[]], [null]])(
    "PAT inválido/revogado (RPC devolve %j) → 401",
    async (data) => {
      m.rpc.mockResolvedValue({ data, error: null });
      const res = await POST(req());
      expect(res.status).toBe(401);
      await expect(res.json()).resolves.toEqual({
        error: expect.stringContaining("inválido ou revogado"),
      });
      expect(res.headers.get("www-authenticate") ?? "").toContain(
        'error="invalid_token"'
      );
      expect(m.rpc).toHaveBeenCalledWith("ia_mcp_autorizar", {
        p_token: TOKEN,
      });
    }
  );

  it("perfil sem papel no programa → 403 sem executar tool nem reservar cota", async () => {
    autorizado(null, []);
    const res = await POST(
      req({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "leitura_geral", arguments: {} } })
    );
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      error: expect.stringContaining("seu papel"),
    });
    expect(m.executarTool).not.toHaveBeenCalled();
    expect(m.consumirLimiteIa).not.toHaveBeenCalled();
  });

  it("papel fora do programa → 403 mesmo com PAT válido", async () => {
    autorizado("estagiario", ["estagiario"]);
    const res = await POST(req());
    expect(res.status).toBe(403);
    expect(m.executarTool).not.toHaveBeenCalled();
  });
});

describe("papeis[] manda; papel primário é fallback", () => {
  const listar = async () => {
    const res = await POST(
      req({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    );
    const { result } = await res.json();
    return (result.tools as { name: string }[]).map((t) => t.name);
  };

  it("papeis preenchido governa o catálogo — o papel primário não vaza", async () => {
    // híbrido: papel primário coordenação, papeis efetivo só mentorado —
    // o catálogo tem que ser o do papeis[], não o do papel
    autorizado("coordenacao", ["mentorado"]);
    expect((await listar()).sort()).toEqual(
      ["leitura_geral", "leitura_jovem"].sort()
    );
  });

  it("tools/call respeita papeis[] — tool de papel 'perdido' é negada antes da cota", async () => {
    autorizado("coordenacao", ["mentorado"]);
    const res = await POST(
      req({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "leitura_coord", arguments: {} },
      })
    );
    const { error } = await res.json();
    expect(error.message).toContain("não está disponível pro seu papel");
    expect(m.consumirLimiteIa).not.toHaveBeenCalled();
    expect(m.executarTool).not.toHaveBeenCalled();
  });

  it.each([[[], "coordenacao"], [null, "coordenacao"]])(
    "papeis %j cai no primário %s",
    async (papeis, papel) => {
      autorizado(papel, papeis as string[] | null);
      expect((await listar()).sort()).toEqual(
        ["leitura_coord", "leitura_geral"].sort()
      );
    }
  );
});

describe("/api/mcp — Bearer OAuth (JWT do Supabase)", () => {
  const reqJwt = (
    body: unknown = { jsonrpc: "2.0", id: 1, method: "initialize" }
  ) => req(body, `Bearer ${JWT}`);

  /** getClaims aceita o JWT; o sub resolve o dono user-9. */
  function jwtValido() {
    m.getClaims.mockResolvedValue({
      data: {
        claims: { sub: "user-9" },
        header: { alg: "ES256", kid: "k1" },
        signature: new Uint8Array(),
      },
      error: null,
    });
  }

  /** Perfil ativo com role primário e vínculos dados. */
  function perfilAtivo(role: string | null, papeis: string[] = []) {
    m.perfil.mockResolvedValue({
      data: { id: "prof-9", role, ativo: true },
      error: null,
    });
    m.vinculos.mockResolvedValue({
      data: papeis.map((papel) => ({ papel })),
      error: null,
    });
  }

  it("JWT inválido/expirado (getClaims sem data) → 401 invalid_token, sem RPC do PAT", async () => {
    const res = await POST(reqJwt());
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate") ?? "").toContain(
      'error="invalid_token"'
    );
    expect(m.getClaims).toHaveBeenCalledWith(JWT);
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.executarTool).not.toHaveBeenCalled();
  });

  it("JWT válido sem perfil vinculado (sub sem linha em profiles) → 401 invalid_token", async () => {
    jwtValido();
    const res = await POST(reqJwt());
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate") ?? "").toContain(
      'error="invalid_token"'
    );
    expect(m.executarTool).not.toHaveBeenCalled();
  });

  it("pessoa desativada (ativo=false) → 401, paridade com a RPC do PAT", async () => {
    jwtValido();
    m.perfil.mockResolvedValue({
      data: { id: "prof-9", role: "supervisor", ativo: false },
      error: null,
    });
    const res = await POST(reqJwt());
    expect(res.status).toBe(401);
    expect(m.vinculos).not.toHaveBeenCalled();
    expect(m.executarTool).not.toHaveBeenCalled();
  });

  it("perfil ativo sem papel no programa → 403 sem executar tool nem reservar cota", async () => {
    jwtValido();
    perfilAtivo(null, []);
    const res = await POST(
      reqJwt({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "leitura_geral", arguments: {} },
      })
    );
    expect(res.status).toBe(403);
    expect(m.executarTool).not.toHaveBeenCalled();
    expect(m.consumirLimiteIa).not.toHaveBeenCalled();
  });

  it("initialize com JWT válido e papel no programa → 200 do protocolo, sem mintar sessão", async () => {
    jwtValido();
    perfilAtivo("supervisor");
    const res = await POST(reqJwt());
    expect(res.status).toBe(200);
    const { result } = await res.json();
    expect(result.serverInfo.name).toBe("realiza-mcp");
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.clientImpersonado).not.toHaveBeenCalled();
    expect(m.clientComTokenUsuario).not.toHaveBeenCalled();
  });

  it("tools/list OAuth usa os vínculos de profile_papeis (primário não vaza)", async () => {
    jwtValido();
    perfilAtivo("coordenacao", ["mentorado"]);
    const res = await POST(
      reqJwt({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    );
    const { result } = await res.json();
    expect(
      (result.tools as { name: string }[]).map((t) => t.name).sort()
    ).toEqual(["leitura_geral", "leitura_jovem"].sort());
  });

  it("tools/call OAuth executa com o PRÓPRIO token via clientComTokenUsuario — nunca o impersonado", async () => {
    jwtValido();
    perfilAtivo("mentorado");
    m.executarTool.mockResolvedValue({ ok: true, dados: { total: 1 } });
    const res = await POST(
      reqJwt({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "leitura_jovem", arguments: {} },
      })
    );
    expect(res.status).toBe(200);
    expect(m.clientComTokenUsuario).toHaveBeenCalledWith(JWT);
    expect(m.clientImpersonado).not.toHaveBeenCalled();
    expect(m.consumirLimiteIa).toHaveBeenCalledWith(
      { comTokenUsuario: true },
      { tool: "leitura_jovem" },
      "mcp"
    );
    expect(m.executarTool).toHaveBeenCalledWith(
      "leitura_jovem",
      {},
      { comTokenUsuario: true },
      "mcp",
      ["mentorado"],
      undefined,
      "req-1"
    );
  });

  it("tools/call OAuth de papel negado barra antes da cota, como no PAT", async () => {
    jwtValido();
    perfilAtivo("mentorado");
    const res = await POST(
      reqJwt({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "leitura_coord", arguments: {} },
      })
    );
    const { error } = await res.json();
    expect(error.message).toContain("não está disponível pro seu papel");
    expect(m.consumirLimiteIa).not.toHaveBeenCalled();
    expect(m.executarTool).not.toHaveBeenCalled();
  });
});

describe("PAPEIS_MCP", () => {
  it("cobre os 5 papéis do programa — sem extra e sem duplicata", () => {
    const fonte = readFileSync(
      path.join(process.cwd(), "src", "lib", "types.ts"),
      "utf8"
    );
    const uniao = /export type AppRole =([\s\S]*?);/.exec(fonte);
    expect(uniao, "união AppRole não achada").toBeTruthy();
    const papeisDoTipo = [...uniao![1].matchAll(/"([^"]+)"/g)].map(
      (m) => m[1]
    );
    expect(new Set(PAPEIS_MCP).size, "duplicata em PAPEIS_MCP").toBe(
      PAPEIS_MCP.length
    );
    expect([...PAPEIS_MCP].sort()).toEqual([...papeisDoTipo].sort());
    expect(PAPEIS_MCP).toHaveLength(5);
  });
});
