// Variante com o path do recurso (RFC 9728 §3.2: o cliente também pode
// montar os metadados anexando o path do recurso à base .well-known).
// Mesmo corpo da rota raiz — o recurso continua sendo <origem>/api/mcp.
import { responderMetadadosRecurso } from "@/lib/ia/mcp-oauth";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return responderMetadadosRecurso(req);
}
