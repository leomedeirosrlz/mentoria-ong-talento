// OAuth 2.1 do servidor MCP (item BACKLOG "MCP do Realiza com OAuth e
// login Google") — o AS (authorization server) é o Supabase Auth do
// projeto: discovery em `<issuer>/.well-known/oauth-authorization-server`,
// registro dinâmico de clientes e consentimento em /oauth/consent.
//
// Este módulo é só a metade "resource server" do nosso lado: metadados
// do recurso (RFC 9728), o desafio WWW-Authenticate dos 401 e o
// reconhecimento PAT × JWT. A resolução de perfil/papéis e a validação
// do JWT moram na rota /api/mcp, junto do caminho PAT que já existia.
import { NextResponse } from "next/server";
import { PAPEIS_MCP } from "@/lib/ia/mcp-papeis";
import type { AppRole } from "@/lib/types";

/** PAT pessoal do MCP (formato de mcp-token.ts). Todo o resto que chega
 *  como Bearer é tratado como access token OAuth (JWT do Supabase) e
 *  validado como tal — PAT nunca passa pela validação de JWT. */
export function ehPatMcp(token: string): boolean {
  return token.startsWith("rlz_mcp_");
}

/** Issuer do AS: derivado da URL pública do Supabase (mesma base que o
 *  client usa), nunca de string literal — projeto trocado, issuer troca
 *  junto, sem EditarEmDoisLugares. */
export function issuerSupabase(): string {
  return `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/auth/v1`;
}

/** Primeiro valor de um header possivelmente em lista (`a, b` dos
 *  proxies) — atrás do Caddy/Cloudflare o host/proto público vem
 *  assim, e só o primeiro é o da borda. */
function primeiroValor(valor: string | null | undefined): string | undefined {
  return valor?.split(",")[0]?.trim() || undefined;
}

/** Origem pública canônica que o cliente MCP deve usar — é nela que o
 *  recurso mora (`<origem>/api/mcp`) e é a partir dela que o cliente
 *  descobre o AS. Atrás de proxy (next start em localhost + Caddy na
 *  frente) o `new URL(req.url).origin` mente o host interno, e o
 *  resource_metadata apontaria pro localhost do servidor. Ordem:
 *  NEXT_PUBLIC_SITE_URL (canônica do deploy, quando http(s) válida) →
 *  x-forwarded-host/host + x-forwarded-proto da request → origin da URL. */
export function origemDoRequest(url: string, cabecalhos?: Headers): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) {
    try {
      const canonica = new URL(site);
      if (canonica.protocol === "http:" || canonica.protocol === "https:") {
        return canonica.origin;
      }
    } catch {
      // env inválida não derruba a rota: cai pros headers de proxy
    }
  }
  const host =
    primeiroValor(cabecalhos?.get("x-forwarded-host")) ??
    primeiroValor(cabecalhos?.get("host"));
  if (host) {
    const proto = primeiroValor(cabecalhos?.get("x-forwarded-proto"));
    const protoUrl = new URL(url).protocol.replace(/:$/, "");
    const seguro =
      proto === "http" || proto === "https"
        ? proto
        : protoUrl === "http" || protoUrl === "https"
          ? protoUrl
          : "https";
    return `${seguro}://${host}`;
  }
  return new URL(url).origin;
}

/** URL dos metadados do recurso protegido (RFC 9728 §3): o que vai no
 *  `resource_metadata` do 401 e onde o cliente MCP busca o AS. */
export function urlMetadadosRecurso(origem: string): string {
  return `${origem}/.well-known/oauth-protected-resource`;
}

/** Desafio dos 401 do /api/mcp (spec de auth do MCP): sem ele o cliente
 *  não sabe onde está o AS e o fluxo OAuth nem começa. `error` só
 *  quando um token foi apresentado e recusado (inválido/expirado). */
export function cabecalhoWwwAuthenticate(
  origem: string,
  opts?: { invalido?: boolean }
): string {
  const base = `Bearer realm="realiza-mcp", resource_metadata="${urlMetadadosRecurso(origem)}"`;
  return opts?.invalido ? `${base}, error="invalid_token"` : base;
}

/** Corpo de `/.well-known/oauth-protected-resource` (e da variante com o
 *  path do recurso): recurso = a URL pública do /api/mcp, AS = Supabase. */
export function corpoMetadadosRecurso(origem: string) {
  return {
    resource: `${origem}/api/mcp`,
    resource_name: "Realiza MCP",
    authorization_servers: [issuerSupabase()],
    bearer_methods_supported: ["header"],
  };
}

/** Extrai o Bearer do `Authorization` (PAT ou JWT OAuth, mesmo header). */
export function extrairBearer(
  authorization: string | null | undefined
): string | undefined {
  return /^Bearer\s+(.+)$/.exec(authorization ?? "")?.[1]?.trim() || undefined;
}

/** Papéis efetivos do caminho OAuth — mesma semântica da RPC
 *  ia_mcp_autorizar (0159): os vínculos de profile_papeis quando existem;
 *  sem nenhum vínculo, cai pro role primário do profiles. */
export function papeisEfetivos(
  papelPrimario: AppRole | null | undefined,
  papeisVinculo: readonly (AppRole | null | undefined)[]
): AppRole[] {
  const vinculados = papeisVinculo.filter((p): p is AppRole => p != null);
  return vinculados.length ? vinculados : papelPrimario ? [papelPrimario] : [];
}

/** Gate PAPEIS_MCP do /api/mcp (403): tem algum papel no programa.
 *  Vale pros dois caminhos — PAT e OAuth compartilham o mesmo gate. */
export function temPapelMcp(papeis: readonly AppRole[]): boolean {
  return papeis.some((p) => PAPEIS_MCP.includes(p));
}

/** Handler compartilhado das duas rotas de metadados: estático, sem
 *  sessão, cache curto (a origem muda por deployment, o AS não). */
export function responderMetadadosRecurso(req: Request) {
  return NextResponse.json(
    corpoMetadadosRecurso(origemDoRequest(req.url, req.headers)),
    {
      headers: { "Cache-Control": "public, max-age=300" },
    }
  );
}
