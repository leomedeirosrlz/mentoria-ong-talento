import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { pathInterno } from "@/lib/utils";
import { DEMO_ROLE_COOKIE, papelDemoValido } from "@/lib/demo/shared";
import { AUTH_COOKIE_NAME } from "@/lib/supabase/config";

export async function updateSession(request: NextRequest) {
  // modo demo: o cookie demo_role dispensa sessão de verdade — a navegação
  // inteira (inclusive /login e /demo) passa sem auth nem refresh de token.
  // Quem sai da demo é o sucesso de um login real: o client de auth apaga
  // os cookies demo no browser (limparCookiesDemo em lib/demo/shared) — até
  // lá a demo convive com a sessão e vence.
  if (papelDemoValido(request.cookies.get(DEMO_ROLE_COOKIE)?.value)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Secure segue o scheme do request, não o build env: cobre dev em http
      // (IP/Tailscale descartaria Secure e a sessão nunca persistiria) E um
      // `next start` servido em http+LAN — que sob NODE_ENV sairia Secure
      // mesmo em http. Cookie sem Secure funciona em https também, então
      // errar pro lado do scheme só degrada a flag, nunca o transporte.
      cookieOptions: {
        name: AUTH_COOKIE_NAME,
        secure: request.nextUrl.protocol === "https:",
        sameSite: "lax",
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Saída de emergência: /auth/sair-limpo precisa rodar MESMO com o token
  // quebrado (é justamente o caso de uso). Sem este bypass, o getClaims
  // abaixo estoura antes do handler e a pessoa fica sem como limpar a
  // sessão — o bug do cookie velho pós-deploy.
  if (request.nextUrl.pathname === "/auth/sair-limpo") {
    return NextResponse.next({ request });
  }

  const p = request.nextUrl.pathname;
  const isPublic =
    p === "/login" || p.startsWith("/login/") ||
    p === "/auth" || p.startsWith("/auth/") ||
    // a landing da demo precisa abrir sem cookie nenhum (ela é quem SETA o
    // cookie); com cookie o bypass acima já resolveu antes daqui
    p === "/demo" || p.startsWith("/demo/") ||
    // /assinar/<token> é a página pública do responsável pelo mentorado —
    // o token na URL é o fator de posse (RPC anon), não a sessão. `/assinar`
    // sozinho segue protegido: é o fluxo logado do termo do voluntário.
    p.startsWith("/assinar/") ||
    // a via assinada em PDF também é baixada pelo token, sem login
    p.startsWith("/api/assinar-token/") ||
    // formulários públicos por token (/f/<token>) — o destinatário responde
    // sem login; a segurança é a RPC (anon não tem grant de tabela, 0034)
    p.startsWith("/f/") ||
    // convite da avaliação por terceiros (/t/<token>) — o indicado pelo
    // jovem responde sem login; mesmo desenho do /f (0103)
    p.startsWith("/t/") ||
    // avaliação estrela do jovem por token (/avaliar/<token>) — mesmo
    // desenho: bearer token + RPC definer, logado fora do dono é recusado
    // pela própria RPC (híbrido 0070)
    p.startsWith("/avaliar/") ||
    // /resumo/<slug> — resumo compartilhável da turma por link obscuro
    // (slug fixo conferido na página; mismatch cai em 404)
    p.startsWith("/resumo/") ||
    // /api/jobs/* — crons da Vercel (169/182/183) não têm sessão Supabase;
    // sem isso o redirect pra /login devolvia 307 e o job nunca rodava. A
    // autenticação é o bearer CRON_SECRET dentro da rota, que responde
    // 401 JSON — nunca redirect.
    p.startsWith("/api/jobs/") ||
    // /api/mcp — clientes MCP (PAT Bearer, sem cookie) tomavam o mesmo 307
    // das crons. A autenticação é o Bearer rlz_mcp_* dentro da rota
    // (ia_mcp_autorizar), que responde 401 JSON — nunca redirect.
    p === "/api/mcp" ||
    // /.well-known/oauth-protected-resource (+ variante /api/mcp) —
    // metadados públicos RFC 9728 do MCP, buscados por cliente sem
    // cookie; barrar aqui devolveria redirect em vez do JSON do AS.
    p.startsWith("/.well-known/") ||
    // /oauth/consent — a página trata a própria sessão (sem login,
    // manda pro /login preservando o retorno com authorization_id);
    // pública aqui pro redirect ser o dela, não o genérico do proxy.
    p.startsWith("/oauth/") ||
    p === "/privacidade" ||
    p === "/termos" ||
    // service worker do push: o navegador rebusca o script sozinho pra
    // checar versão, inclusive sem sessão — redirect pro /login quebraria
    // a atualização. É estático, sem dado nenhum
    p === "/sw.js" ||
    // /api/push/disparo — chamado pelo gatilho da 0263 via pg_net, sem
    // sessão. A autenticação é o bearer PUSH_DISPARO_SEGREDO dentro da rota,
    // que responde 401 JSON — nunca redirect
    p === "/api/push/disparo";

  let user: { id: string } | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    user = data?.claims ? { id: data.claims.sub as string } : null;
  } catch {
    // token ilegível/sem refresh (o cookie velho pós-deploy): não derruba
    // a request. Em rota pública segue como anônimo — o /login abre e a
    // pessoa consegue entrar; em rota privada limpa os cookies de auth e
    // manda pro login, que é a auto-recuperação no lugar do 500.
    if (isPublic) {
      return NextResponse.next({ request });
    }
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "?motivo=sessao";
    const res = NextResponse.redirect(destino);
    for (const c of request.cookies.getAll()) {
      if (c.name.startsWith("sb-")) {
        res.cookies.set(c.name, "", { path: "/", maxAge: 0 });
      }
    }
    return res;
  }


  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    // preserva o destino (path+query) pro login devolver depois do magic link —
    // ex.: nudge do WhatsApp pousa em /duplas/{id} deslogado e volta pra lá
    const destino = p + request.nextUrl.search;
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(destino)}`;
    return NextResponse.redirect(url);
  }

  if (user && request.nextUrl.pathname === "/login") {
    const next = request.nextUrl.searchParams.get("next");
    const destino = pathInterno(next) ?? "/";
    return NextResponse.redirect(new URL(destino, request.url));
  }

  return supabaseResponse;
}
