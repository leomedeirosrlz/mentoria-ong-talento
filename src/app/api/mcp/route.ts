// Servidor MCP do programa (REALIZA-326, plano ia-chatbot-mcp §6) —
// Streamable HTTP num route handler, stateless, sem processo extra.
// Um registry só, dois transportes: as tools são as MESMAS do chat
// (IA_TOOLS/executarTool) — aqui muda a autenticação (PAT no lugar do
// cookie) e o envelope (JSON-RPC no lugar de SSE).
//
// Auth: dois Bearer convivem no mesmo `Authorization`:
//   · PAT `rlz_mcp_…` — a RPC ia_mcp_autorizar resolve sha256 → profile
//     + papéis (caminho original, sem regressão);
//   · access token OAuth 2.1 do Supabase (JWT) — validado com
//     auth.getClaims(token), perfil resolvido por user_id = sub e os
//     papéis montados com a mesma lógica da RPC (profile_papeis com
//     fallback pro role primário). Os clientes MCP modernos (Claude)
//     conectam por OAuth: o 401 leva WWW-Authenticate apontando pros
//     metadados do recurso (/.well-known/oauth-protected-resource),
//     que indicam o issuer do Supabase.
// Todos os papéis conectam (fase escrita): o gate PAPEIS_MCP cobre o
// programa inteiro e o allowlist fino mora no `roles` de cada tool.
// Execução: JWT do dono sob RLS — PAT vira sessão via clientImpersonado,
// OAuth roda com o próprio access token (clientComTokenUsuario); a RLS
// decide o escopo exatamente como no chat; service-role só autentica.
// Tools `escreve` passam pelo envelope pendente_confirmacao (0163):
// a 1ª chamada devolve prévia sem efeito, a 2ª consome e executa.
//
// A rota fica FORA da auth do proxy: o middleware só protege páginas;
// /api/* passa direto e quem barra é o Bearer aqui.

import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ESCRITAS_DOMINIO, executarTool, IA_TOOL_CATALOGO } from "@/lib/ia/tools";
import { MCP_INSTRUCOES } from "@/lib/ia/mcp-prompt";
import { consumirLimiteIa } from "@/lib/ia/rate-limit";
import { clientComTokenUsuario, clientImpersonado } from "@/lib/ia/impersonar";
import {
  cabecalhoWwwAuthenticate,
  ehPatMcp,
  extrairBearer,
  origemDoRequest,
  papeisEfetivos,
  temPapelMcp,
} from "@/lib/ia/mcp-oauth";
import type { AppRole } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// todos os papéis conectam via MCP (fase escrita): a execução roda sob o
// JWT real do dono — RLS + allowlist `roles` de cada tool + o envelope
// pendente_confirmacao pra qualquer escrita; este gate passou a ser só
// "tem papel no programa", não mais staff-only. A lista mora em
// mcp-papeis: a mesma fonte que esconde a seção de token pra perfil sem
// papel (um PAT daí tomaria 403 aqui mesmo).

const Rpc = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

// da mais nova pra mais antiga: o cliente que pede uma destas recebe a
// mesma de volta; pedido desconhecido recebe a mais nova (spec, lifecycle)
const PROTOCOLOS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const negociarProtocolo = (pedido: unknown): string =>
  PROTOCOLOS.find((v) => v === pedido) ?? PROTOCOLOS[0];

/** Nas escritas o segundo passo leva `confirmacao_id`, que fica fora do
 *  schema de domínio: sem anunciá-lo, o cliente que valida pelo schema não
 *  consegue confirmar. */
function esquemaDeEntrada(t: (typeof IA_TOOL_CATALOGO)[number]) {
  const json = z.toJSONSchema(t.schema);
  if (!t.escreve) return json;
  return {
    ...json,
    properties: {
      ...json.properties,
      confirmacao_id: {
        type: "string",
        format: "uuid",
        description:
          "Vem na prévia. Envie junto dos mesmos argumentos só depois do sim da pessoa.",
      },
    },
  };
}

function rpcResult(id: unknown, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result });
}
function rpcErro(id: unknown, code: number, message: string) {
  return NextResponse.json({
    jsonrpc: "2.0",
    id: id ?? null,
    error: { code, message },
  });
}

/** Service client SÓ pra autenticar o PAT (ia_mcp_autorizar roda antes de
 *  sabermos quem é o dono). A execução das tools usa clientImpersonado —
 *  JWT real do dono, RLS decide o escopo (sdd D1). Service-role bypassaria
 *  a RLS: um PAT de supervisor leria como coordenador — priv-esc por canal
 *  externo com credencial de longa duração. */
function clientServico() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export async function POST(req: Request) {
  // ---- auth: dois Bearers no mesmo Authorization (PAT ou JWT OAuth) ----
  // Todo 401 leva WWW-Authenticate apontando pros metadados do recurso —
  // é por ele que o cliente MCP descobre o AS (Supabase) e começa o
  // fluxo OAuth. `error="invalid_token"` só quando um token foi
  // apresentado e recusado; sem token, desafio puro.
  const origem = origemDoRequest(req.url, req.headers);
  const naoAutorizado = (invalido: boolean, error: string) =>
    NextResponse.json(
      { error },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": cabecalhoWwwAuthenticate(origem, { invalido }),
        },
      }
    );
  const token = extrairBearer(req.headers.get("authorization"));
  if (!token) {
    return naoAutorizado(
      false,
      "Token ausente — Authorization: Bearer rlz_mcp_… ou JWT OAuth."
    );
  }
  const supabase = clientServico();

  // identidade resolvida pros dois caminhos: quem executa as tools é
  // sempre o dono sob RLS — PAT vira sessão mintada (clientImpersonado),
  // JWT OAuth roda com o próprio token (clientComTokenUsuario)
  let userId: string | null = null;
  // lazy: o client de execução só nasce no tools/call — initialize e
  // tools/list não pagam mint de sessão nem montam client à toa
  let resolverClientExec: (() => Promise<unknown>) | null = null;
  let papeis: AppRole[] = [];

  if (ehPatMcp(token)) {
    // ---- caminho PAT (original, sem regressão) ----
    const { data: authRows } = await supabase.rpc("ia_mcp_autorizar", {
      p_token: token,
    });
    const autorizado = authRows?.[0] as
      | {
          profile_id: string;
          user_id: string | null;
          papel: AppRole | null;
          papeis: AppRole[];
        }
      | undefined;
    if (!autorizado) {
      return naoAutorizado(true, "Token inválido ou revogado.");
    }
    userId = autorizado.user_id;
    papeis = papeisEfetivos(autorizado.papel, autorizado.papeis ?? []);
    const donoId = autorizado.user_id;
    resolverClientExec =
      donoId != null ? () => clientImpersonado(donoId) : null;
  } else {
    // ---- caminho OAuth (JWT do Supabase) ----
    // getClaims valida assinatura (JWKS do AS) + exp; sub é o user_id.
    const { data: claims } = await supabase.auth.getClaims(token);
    const sub = claims?.claims?.sub;
    if (!sub) {
      return naoAutorizado(true, "Token inválido ou expirado.");
    }
    // perfil por user_id = sub, via service-role (ainda não sabemos quem
    // é o dono antes de resolver; a execução NÃO usa este client)
    const { data: perfil } = await supabase
      .from("profiles")
      .select("id, role, ativo")
      .eq("user_id", sub)
      .maybeSingle();
    // pessoa desativada = 401 (paridade com o gate `ativo` da RPC 0159)
    if (!perfil || !perfil.ativo) {
      return naoAutorizado(true, "Token inválido ou expirado.");
    }
    const { data: vinculos } = await supabase
      .from("profile_papeis")
      .select("papel")
      .eq("profile_id", perfil.id);
    userId = sub;
    papeis = papeisEfetivos(
      perfil.role as AppRole | null,
      (vinculos ?? []).map((v) => v.papel as AppRole | null)
    );
    resolverClientExec = () => Promise.resolve(clientComTokenUsuario(token));
  }

  if (!temPapelMcp(papeis)) {
    return NextResponse.json(
      { error: "O acesso por IA externa ainda não está disponível pro seu papel." },
      { status: 403 }
    );
  }

  // ---- JSON-RPC ----
  const body = await req.json().catch(() => null);
  const msg = Rpc.safeParse(body);
  if (!msg.success) return rpcErro(null, -32700, "Pedido inválido.");
  const { id, method, params } = msg.data;

  // notificações do protocolo (sem id → sem resposta). A spec pede 202
  // sem corpo: cliente estrito trata outro status como falha de conexão
  if (id == null && method.startsWith("notifications/")) {
    return new Response(null, { status: 202 });
  }

  switch (method) {
    case "initialize":
      return rpcResult(id, {
        protocolVersion: negociarProtocolo(params?.protocolVersion),
        capabilities: { tools: {} },
        serverInfo: { name: "realiza-mcp", version: "1.0.0" },
        instructions: MCP_INSTRUCOES,
      });
    case "ping":
      return rpcResult(id, {});
    case "tools/list": {
      // IA_ESCRITAS=0 esconde as do domínio também do catálogo — o
      // gate no executarTool é a garantia; aqui elas nem aparecem
      const escritasOff = process.env.IA_ESCRITAS === "0";
      const tools = IA_TOOL_CATALOGO.filter(
        (t) =>
          t.roles.some((r) => papeis.includes(r)) &&
          !(escritasOff && ESCRITAS_DOMINIO.has(t.nome))
      ).map((t) => ({
        name: t.nome,
        description: t.descricao,
        inputSchema: esquemaDeEntrada(t),
        annotations: t.anotacoes,
      }));
      return rpcResult(id, { tools });
    }
    case "tools/call": {
      const nome = params?.name;
      const args = params?.arguments ?? {};
      if (typeof nome !== "string") {
        return rpcErro(id, -32602, "params.name ausente.");
      }
      // execução com o JWT real do dono (sdd D1): RLS escopa as queries
      // — supervisor vê só o supervisionado, como no chat. PAT resolve o
      // client mintando a sessão do dono; OAuth usa o próprio access
      // token já validado. Fail-closed (ambos): sem client a rota não
      // cai de volta pro service-role (seria o priv-esc que fechamos).
      if (!userId) {
        return rpcErro(id, -32000, "Conta sem usuário vinculado.");
      }
      const clientExec = (await resolverClientExec?.()) as Awaited<
        ReturnType<typeof clientImpersonado>
      > | undefined;
      if (!clientExec) {
        return rpcErro(
          id,
          -32000,
          "Não consegui autenticar a execução — tente de novo."
        );
      }
      // gate por papel ANTES de reservar o slot do rate-limit — chamada
      // negada não pode queimar a cota do dono
      const tool = IA_TOOL_CATALOGO.find((t) => t.nome === nome);
      if (!tool) return rpcErro(id, -32602, "Tool desconhecida.");
      if (!tool.roles.some((r) => papeis.includes(r))) {
        return rpcErro(
          id,
          -32000,
          "Esta consulta não está disponível pro seu papel."
        );
      }
      // mesmo limite do chat (20/min por pessoa) — a PAT é da pessoa, o
      // dono responde pelo uso dela; a reserva é atômica sob lock
      const limite = await consumirLimiteIa(clientExec, { tool: nome }, "mcp");
      if (!limite.permitido) {
        return rpcErro(
          id,
          -32000,
          "Limite de consultas por minuto atingido — aguarde um instante e tente de novo."
        );
      }
      const r = await executarTool(
        nome,
        args,
        clientExec,
        "mcp",
        papeis,
        undefined,
        limite.requestId
      );
      if (!r.ok) {
        return rpcResult(id, {
          content: [
            { type: "text", text: r.erro },
            ...(r.previa
              ? [
                  {
                    type: "text",
                    text: JSON.stringify({ pendente_confirmacao: r.previa }),
                  },
                ]
              : []),
          ],
          isError: true,
        });
      }
      return rpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(r.dados) }],
      });
    }
    default:
      return rpcErro(id, -32601, `Método desconhecido: ${method}`);
  }
}

// Streamable HTTP prevê GET/SSE pra server→client; este servidor não
// emite notificações — 405 documentado em vez de aceitar e calar
export function GET() {
  return NextResponse.json(
    { error: "Somente POST (JSON-RPC)." },
    { status: 405, headers: { Allow: "POST" } }
  );
}
