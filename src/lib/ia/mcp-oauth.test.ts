import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cabecalhoWwwAuthenticate,
  corpoMetadadosRecurso,
  ehPatMcp,
  extrairBearer,
  issuerSupabase,
  origemDoRequest,
  papeisEfetivos,
  responderMetadadosRecurso,
  temPapelMcp,
  urlMetadadosRecurso,
} from "./mcp-oauth";

const ORIGEM = "https://app.realiza.vc";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ehPatMcp / extrairBearer", () => {
  it("reconhece o PAT pelo prefixo e o resto como JWT OAuth", () => {
    expect(ehPatMcp("rlz_mcp_abc123")).toBe(true);
    expect(ehPatMcp("eyJhbGciOiJIUzI1NiJ9.payload.sig")).toBe(false);
    expect(ehPatMcp("")).toBe(false);
  });

  it("extrai o Bearer aparando espaços; sem header, undefined", () => {
    expect(extrairBearer("Bearer rlz_mcp_abc")).toBe("rlz_mcp_abc");
    expect(extrairBearer("Bearer   eyJhbGciOiJIUzI1NiJ9.x.y  ")).toBe(
      "eyJhbGciOiJIUzI1NiJ9.x.y"
    );
    expect(extrairBearer(null)).toBeUndefined();
    expect(extrairBearer(undefined)).toBeUndefined();
    expect(extrairBearer("Basic abc")).toBeUndefined();
    expect(extrairBearer("Bearer ")).toBeUndefined();
  });
});

describe("issuer e origem", () => {
  it("deriva o issuer da URL pública do Supabase, sem barra final", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://xyz.supabase.co/");
    expect(issuerSupabase()).toBe("https://xyz.supabase.co/auth/v1");
  });

  it("tira a origem da URL da request e monta os metadados do recurso", () => {
    expect(origemDoRequest(`${ORIGEM}/api/mcp?x=1`)).toBe(ORIGEM);
    expect(urlMetadadosRecurso(ORIGEM)).toBe(
      `${ORIGEM}/.well-known/oauth-protected-resource`
    );
  });
});

describe("cabecalhoWwwAuthenticate", () => {
  it("sem token recusado: desafio puro com resource_metadata", () => {
    const cab = cabecalhoWwwAuthenticate(ORIGEM);
    expect(cab).toContain(`resource_metadata="${ORIGEM}/.well-known/oauth-protected-resource"`);
    expect(cab).not.toContain("invalid_token");
  });

  it("com token apresentado e recusado: error=invalid_token", () => {
    const cab = cabecalhoWwwAuthenticate(ORIGEM, { invalido: true });
    expect(cab).toContain('error="invalid_token"');
    expect(cab).toContain("resource_metadata=");
  });
});

describe("corpoMetadadosRecurso / responderMetadadosRecurso", () => {
  it("aponta o recurso pro /api/mcp e o AS pro issuer do Supabase", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://xyz.supabase.co");
    const corpo = corpoMetadadosRecurso(ORIGEM);
    expect(corpo.resource).toBe(`${ORIGEM}/api/mcp`);
    expect(corpo.authorization_servers).toEqual([
      "https://xyz.supabase.co/auth/v1",
    ]);
    expect(corpo.bearer_methods_supported).toEqual(["header"]);
  });

  it("responde 200 JSON com cache público curto, sem sessão", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://xyz.supabase.co");
    const res = responderMetadadosRecurso(
      new Request(`${ORIGEM}/.well-known/oauth-protected-resource`)
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    const corpo = await res.json();
    expect(corpo.resource).toBe(`${ORIGEM}/api/mcp`);
  });
});

describe("papeisEfetivos (mesma semântica da RPC ia_mcp_autorizar)", () => {
  it("vínculos de profile_papeis vencem o role primário", () => {
    expect(papeisEfetivos("mentorado", ["mentor_dpp", "supervisor"])).toEqual([
      "mentor_dpp",
      "supervisor",
    ]);
  });

  it("sem vínculos, cai pro role primário", () => {
    expect(papeisEfetivos("supervisor", [])).toEqual(["supervisor"]);
    expect(papeisEfetivos("supervisor", [null, undefined])).toEqual([
      "supervisor",
    ]);
  });

  it("sem vínculo nem primário, lista vazia", () => {
    expect(papeisEfetivos(null, [])).toEqual([]);
    expect(papeisEfetivos(undefined, [null])).toEqual([]);
  });
});

describe("temPapelMcp (gate 403 dos dois caminhos)", () => {
  it("aceita quem tem algum papel no programa", () => {
    expect(temPapelMcp(["mentorado"])).toBe(true);
    expect(temPapelMcp(["coordenacao"])).toBe(true);
    expect(temPapelMcp(["mentor_dpp", "mentor_especialista"])).toBe(true);
  });

  it("recusa lista vazia (perfil sem papel no programa)", () => {
    expect(temPapelMcp([])).toBe(false);
  });
});
