import { createBrowserClient } from "@supabase/ssr";
import {
  createClient as createSupabaseClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { demoRoleClient } from "@/lib/demo/shared";
// O stub + dataset demo (~4,7k linhas) entram em todo chunk que importa
// este módulo — ou seja, quase toda a árvore client. Tornar o desvio
// lazy exigiria createClient() async e 22 arquivos de callers síncronos
// encadeando .from() na hora. Recomendado quando houver janela: mover o
// desvio pra uma fronteira explícita (ex.: provider do /demo com seu
// próprio entry "supabase-client-demo") e deixar este módulo livre de
// demo/*.
import { createDemoClient } from "@/lib/demo/client-stub";
import { AUTH_COOKIE_NAME } from "@/lib/supabase/config";

// Secure follows the real page scheme, not NODE_ENV: a prod build served
// over http+IP/hostname (Tailscale, LAN) makes the browser drop Secure
// cookies and the session never persists (login "doesn't enter"). The
// window guard covers SSR — no cookie is written there anyway. Same rule
// as the demo cookie (src/lib/demo/mode.ts).
const SECURE =
  typeof window !== "undefined" && window.location.protocol === "https:";

// O Supabase local responde `Allow-Origin: *` junto com
// `Allow-Credentials: true`; browsers rejeitam essa combinação. Em vez de
// depender de CORS entre localhost/Tailscale e a porta 54321, o browser fala
// com /supabase no mesmo host e o Next faz o proxy server-side (next.config).
function supabaseUrl(): string {
  if (typeof window !== "undefined") {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    // Loopback só resolve no aparelho do servidor: preview aberta pela
    // tailnet/rede fazia o navegador chamar o próprio localhost, o fetch
    // morria antes do GoTrue e o login respondia erro genérico. URL
    // loopback usa o proxy same-origin (/supabase, rewrite no next.config)
    // sem depender da flag de deploy; flag explícita segue valendo.
    let loopback = false;
    try {
      const host = new URL(url).hostname;
      loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
    } catch {
      loopback = false;
    }
    if (process.env.NEXT_PUBLIC_SUPABASE_PROXY === "1" || loopback) {
      return `${window.location.origin}/supabase`;
    }
    return url;
  }
  return process.env.NEXT_PUBLIC_SUPABASE_URL!;
}

// clientes browser são singletons por storageKey: cada createBrowserClient
// solto criava outro GoTrueClient sobre o mesmo cookie e disparava o warning
// "Multiple GoTrueClient instances" (o cliente é feito pra ser compartilhado)
let browserClient: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;
let otpClient: SupabaseClient | null = null;

function realClient() {
  browserClient ??= createBrowserClient(
    supabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    // mesmo Secure/nome dos cookies server-side — o client grava a sessão via
    // document.cookie no login/refresh e sem isso derrubaria a flag
    {
      cookieOptions: {
        name: AUTH_COOKIE_NAME,
        secure: SECURE,
        sameSite: "lax",
      },
    }
  ) as SupabaseClient;
  return browserClient;
}

export function createClient() {
  // modo demo: sem sessão real — devolve um client falso sobre o dataset
  // local (src/lib/demo/data.ts). Leituras resolvem do dataset; escritas
  // voltam com DEMO_MSG pra UI avisar que nada foi gravado.
  if (demoRoleClient()) {
    return createDemoClient() as unknown as SupabaseClient;
  }
  return realClient();
}

/** Client de fluxos de autenticação — NUNCA desvia pra demo: quem está em
 *  /login ou /auth/* quer sessão de verdade, mesmo com o cookie demo_role
 *  ativo (quem sai da demo é o limparCookiesDemo no sucesso do login).
 *  detectSessionInUrl desligado: todas as rotas de auth leem o hash na mão —
 *  com o default true o client podia consumir #access_token/#refresh_token
 *  antes do useEffect da página, queimando o refresh de uso único antes do
 *  handoff publicar os tokens. */
export function createAuthClient() {
  authClient ??= createBrowserClient(
    supabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        name: AUTH_COOKIE_NAME,
        secure: SECURE,
        sameSite: "lax",
      },
      auth: { detectSessionInUrl: false },
    }
  ) as SupabaseClient;
  return authClient;
}

/** Client dedicado ao pedido de magic link. O client ssr força flowType
 *  pkce e ignora a opção — o code_verifier mora no browser que pede, e um
 *  link aberto em outro navegador/app de e-mail quebrava a troca em
 *  /auth/confirm. Um client implícito descartável manda o link sem
 *  code_challenge: a sessão chega no hash (#access_token) e qualquer
 *  navegador resolve. persistSession desligado — quem grava a sessão é o
 *  client principal via setSession no landing. */
export function createOtpClient(): SupabaseClient {
  // auth é sempre real — com demo_role ativo o stub retornava falha e o
  // magic link nunca era enviado
  otpClient ??= createSupabaseClient(
    supabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "implicit",
        persistSession: false,
        detectSessionInUrl: false,
        autoRefreshToken: false,
        // own key so the OTP client doesn't trip the "multiple
        // GoTrueClient instances" warning against the main client's
        // storage — the session is never persisted anyway
        storageKey: "realiza-otp",
      },
    }
  ) as SupabaseClient;
  return otpClient;
}
