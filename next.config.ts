import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Worktrees locais compartilham o node_modules por symlink (o .pnpm real
// mora no worktree-mãe). O Turbopack recusa symlink que sai do filesystem
// root — quando o realpath escapa do diretório do projeto, o root sobe
// pro ancestral comum dos dois; checkout normal não muda nada
// (root === diretório do projeto, o default).
const DIR = path.dirname(fileURLToPath(import.meta.url));
const nmPath = path.join(DIR, "node_modules");
const nmReal = fs.existsSync(nmPath) ? fs.realpathSync(nmPath) : nmPath;
const turboRoot = nmReal.startsWith(DIR + path.sep)
  ? DIR
  : (() => {
      const a = DIR.split(path.sep);
      const b = nmReal.split(path.sep);
      let i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return a.slice(0, i).join(path.sep) || path.sep;
    })();

// Segunda barreira contra XSS (hoje não há sink de markup) + clickjacking:
// /assinar/<token> e /f/<token> são públicas por token e nunca podem virar
// iframe de phishing.
const CSP = [
  "default-src 'self'",
  // 'unsafe-inline' é exigência do hydration/RSC do Next sem nonce middleware;
  // 'unsafe-eval' só em dev — React Dev o usa pra reconstruir callstacks
  // (em produção o React nunca chama eval, então a diretiva fica fora)
  // 'wasm-unsafe-eval' habilita WebAssembly.instantiate — exigência do
  // DuckDB-WASM do explorador de adoção (fase B) no Chrome; sem ela o
  // módulo nem compila. Escopo estreito: só libera compilar wasm, não
  // eval de JS.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${
    process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""
  }`,
  "style-src 'self' 'unsafe-inline'",
  // supabase.co = avatares (bucket público), gravatar = fallback por e-mail,
  // blob: = preview de avatar via createObjectURL, data: = ícone embutido
  "img-src 'self' data: blob: https://*.supabase.co https://*.gravatar.com",
  // supabase-js no browser: REST/Auth por https, Realtime por wss.
  // e2e/app roda contra o supabase local do CI (http://127.0.0.1:54321) —
  // inclui a origem quando o projeto não é *.supabase.co (loopback é seguro).
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co${
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.endsWith(".supabase.co")
      ? ` ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin}`
      : ""
  }`,
  "font-src 'self'",
  // preview do Acervo embute o PDF do bucket via /api/material → signed URL;
  // frame-src (não object-src) cobre o iframe — plugins continuam proibidos
  "frame-src 'self' https://*.supabase.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// supabase local de dev/e2e (não-*.supabase.co) também hospeda avatares —
// mesma régua do connect-src do CSP: a origem explícita da env entra na
// whitelist. Em prod a URL é *.supabase.co e o pattern https cobre.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const remotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  // avatares: bucket público do supabase + fallback gravatar — os mesmos
  // hosts do img-src do CSP (upload até 10MB virava src crua do <img>)
  { protocol: "https", hostname: "*.supabase.co" },
  { protocol: "https", hostname: "*.gravatar.com" },
  ...(supabaseUrl && !supabaseUrl.endsWith(".supabase.co")
    ? [
        {
          protocol: new URL(supabaseUrl).protocol.replace(":", "") as
            | "http"
            | "https",
          hostname: new URL(supabaseUrl).hostname,
          port: new URL(supabaseUrl).port,
        },
      ]
    : []),
];

// Proxy same-origin pro Supabase local: o browser chama /supabase no host da
// aplicação e o Next repassa pro 127.0.0.1:54321. Evita o CORS inválido do
// Kong (`*` + `Allow-Credentials: true`) sem expor a porta 54321 ao celular.
// URL loopback vira alvo do proxy mesmo sem SUPABASE_PROXY_TARGET: é a
// mesma régua do supabaseUrl() no browser (client.ts) — preview por
// tailnet/rede chamaria o localhost do aparelho do usuário e o login
// morreria em fetch antes de chegar no GoTrue.
const supabaseLoopback = (() => {
  try {
    const host = new URL(supabaseUrl ?? "").hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
})();
const supabaseProxyTarget =
  process.env.SUPABASE_PROXY_TARGET ||
  (supabaseLoopback ? supabaseUrl : undefined);

// Version skew no self-host: cliente de build antigo precisa cair em hard
// navigation em vez de chamar asset/action inexistente. O fallback aleatório
// protege builds sem versão explícita; builds distintos não dividem o mesmo id.
const deploymentId =
  process.env.DEPLOYMENT_VERSION ||
  process.env.GIT_SHA ||
  process.env.NEXT_DEPLOYMENT_ID ||
  randomUUID();

// `next start` avalia este arquivo de novo: sem variável explícita sortearia
// outro id e o navegador baixaria cada chunk duas vezes (`?dpl=` diferentes).
// No start vale o id que o build gravou; o build nunca lê o anterior.
function idGravadoNoBuild(): string | undefined {
  try {
    const arquivo = path.join(DIR, ".next", "required-server-files.json");
    return JSON.parse(fs.readFileSync(arquivo, "utf8")).config.deploymentId;
  } catch {
    return undefined;
  }
}

const nextConfig: NextConfig = {
  // sem "X-Powered-By: Next.js" — banner de stack não ajuda ninguém
  poweredByHeader: false,
  deploymentId,
  images: { remotePatterns },
  // Explorador de adoção (REALIZA-417 fase B): os binários do
  // @duckdb/duckdb-wasm (wasm + worker pré-empacotado, bundles mvp/eh sem
  // thread) são emitidos como assets — o import devolve a URL e o
  // download só acontece quando o explorador abre, num chunk lazy.
  turbopack: {
    root: turboRoot,
    rules: {
      "duckdb-{mvp,eh}.wasm": { type: "asset" },
      "duckdb-browser-{mvp,eh}.worker.js": { type: "asset" },
    },
  },
  // router cache do cliente: tela dinâmica revisitada em até 30s renderiza
  // do payload guardado em vez de refazer todas as queries no banco. As
  // actions já invalidam com revalidatePath — escrita continua fresca.
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  // build autocontido pro deploy em Docker fora da Vercel: gera
  // .next/standalone (server.js + node_modules traçado) — a imagem final
  // carrega standalone + static + public apenas
  output: "standalone",
  // docs/rag/*.md é lido via fs pelas páginas documento/[slug] em runtime
  // (a rota renderiza por request — a auth do layout a torna dinâmica) e o
  // trace automático não enxerga leitura de diretório. Sem o include, o
  // standalone e a function da Vercel não carregam o corpus e as páginas
  // de documento cairiam em 404.
  outputFileTracingIncludes: {
    // O painel de evals lê o corpus em runtime; sem o include explícito o
    // standalone não carrega o JSON e /api/ia/evals quebra com ENOENT.
    "/api/ia/evals": ["./tests/evals/casos.json"],
    "/materiais/documento/*": ["./docs/rag/**/*.md"],
    "/jovem/materiais/documento/*": ["./docs/rag/**/*.md"],
    // roteiros do plano (020): as rotas da semana e as superfícies de
    // lazy (ficha, agenda do jovem) leem docs/rag no server
    "/duplas/*/roteiro/*": ["./docs/rag/**/*.md"],
    "/jovem/roteiro/*": ["./docs/rag/**/*.md"],
    "/duplas/*": ["./docs/rag/**/*.md"],
    "/jovem/agenda": ["./docs/rag/**/*.md"],
  },
  // acesso ao dev server a partir de outros dispositivos (celular via LAN
  // ou Tailscale): sem a origem aqui o Next bloqueia os endpoints de dev —
  // o HMR falha, a hydration nunca roda e a página renderiza morta (SSR
  // ok, zero interatividade). Casa por hostname: IP e MagicDNS da máquina.
  allowedDevOrigins: [
    "192.168.15.6",
    "100.113.24.100",
    "thixmachine2.tailf3e87b.ts.net",
    // nb-linux (WSL do notebook atual)
    "192.168.15.4",
    "100.116.25.126",
    "nb-linux.tailf3e87b.ts.net",
    // loopback explícito — proxies de preview locais chegam como 127.0.0.1
    "127.0.0.1",
    "localhost",
  ],
  async rewrites() {
    // A prévia anônima serve só estes quatro modelos; as URLs da campanha
    // continuam atrás da sessão. Não há exceção global por extensão.
    const modelosDemo = ["cde78", "cjk01-estojo", "cjk01-canetas", "cpo86"].map(nome => ({
      source: `/demo/campanha-031/3d/${nome}.glb`,
      destination: `/campanha-031/3d/${nome}.glb`,
    }));
    return [
      ...modelosDemo,
      ...(supabaseProxyTarget ? [{
        source: "/supabase/:path*",
        destination: `${supabaseProxyTarget}/:path*`,
      }] : []),
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          // fallback pros browsers sem CSP (frame-ancestors cobre os novos)
          { key: "X-Frame-Options", value: "DENY" },
          // a Vercel já injeta HSTS na borda — aqui cobre qualquer outro host
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ],
      },
      // service worker do push (guia PWA do Next): sem cache pra versão nova
      // valer na hora; CSP própria mínima — o SW não carrega nada de fora
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

const comSentry = withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "realizavc",

  project: "realizamentoria-nextjs",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",
});

export default function config(phase: string) {
  if (phase !== PHASE_PRODUCTION_SERVER) return comSentry;
  return { ...comSentry, deploymentId: idGravadoNoBuild() ?? deploymentId };
}
