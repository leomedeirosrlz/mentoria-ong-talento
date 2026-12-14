// /.well-known/oauth-protected-resource (RFC 9728) — metadados públicos
// do servidor MCP: recurso = <origem>/api/mcp, AS = Supabase Auth. É o
// destino do `resource_metadata` no WWW-Authenticate dos 401 do
// /api/mcp; sem sessão, cache curto. A liberação no proxy/middleware
// mora em proxy.ts (matcher) e lib/supabase/middleware.ts (isPublic).
import { responderMetadadosRecurso } from "@/lib/ia/mcp-oauth";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return responderMetadadosRecurso(req);
}
