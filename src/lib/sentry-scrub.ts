// Scrubbing compartilhado dos 3 runtimes do Sentry (client, node, edge).
// Dois tipos de segredo viajam na URL e precisam sair do evento:
// 1. bearer tokens no PATH — /f/<token>, /t/<token>, /assinar/<token>,
//    /avaliar/<token>, /resumo/<slug>, /api/assinar-token/<token>
// 2. credenciais de auth no QUERY/FRAGMENT — #access_token/#refresh_token do
//    magic link implícito, ?h= (nonce do handoff — bearer single-use grant
//    anon), ?code=/?token_hash= (pkce/otp), ?next= (path com token embutido
//    url-encoded), ?to= do /api/nudge (URL wa.me com celular do mentor).
// dataCollection.urlQueryParams só filtra query por nome de parâmetro —
// fragment e valores dentro de breadcrumbs/request.url passam crus. Por isso
// o scrub roda aqui, antes do envio, em qualquer runtime (edge-safe).
import type { Breadcrumb, Event } from "@sentry/nextjs";

const BEARER_PATH =
  /(\/(?:f|t|assinar|avaliar|resumo|api\/assinar-token)\/)[^/?#&\s'"]+/g;

const SECRET_PARAM =
  /(^|[?&#])(access_token|refresh_token|token_hash|id_token|code|h|state|next|to|error_code|error_description|args\[\]|args%5B%5D)=[^&#\s]*/gi;

// Fragmento de URL nunca é necessário pra debugar, mas o '#' também aparece
// em texto que não é URL — notadamente "Minified React error #NNN". Primeiro
// cai fora qualquer fragmento abertamente credencial (mesmo sem URL em volta);
// depois o fragmento genérico some só quando o token antes dele parece URL/path.
const SENSITIVE_FRAGMENT =
  /#(?=(?:access_token|refresh_token|token_hash|id_token|code|h|state|next|to|error_code|error_description)=)[^\s"'<>]*/gi;

const stripUrlFragments = (value: string) =>
  value
    .replace(SENSITIVE_FRAGMENT, "")
    .replace(
      /((?:[a-z][a-z0-9+.-]*:\/\/|\/)[^\s"'<>]*?)#[^\s"'<>]*/gi,
      "$1"
    );

const scrubUrl = (url: string) =>
  stripUrlFragments(url)
    .replace(BEARER_PATH, "$1[redacted]")
    .replace(SECRET_PARAM, "$1$2=[redacted]");

const normalizeEnvironment = (value: string | undefined) => {
  const env = value?.trim();
  if (!env) return null;
  if (env === "development") return "local";
  if (env === "test") return "ci";
  return env;
};

/** Ambiente explícito do Sentry. VERCEL_ENV ganha quando existe porque é a
 *  plataforma; APP_ENV é override operacional do self-host. `self-host` é
 *  produção real e vira environment production — a plataforma vai na tag
 *  deploy_target. Sem nenhuma env explícita, o fallback é local: NODE_ENV
 *  production descreve só o tipo de build. */
export function resolveSentryEnvironment(env: {
  appEnv?: string;
  vercelEnv?: string;
  nodeEnv?: string;
}): string {
  const explicit = normalizeEnvironment(env.vercelEnv) ?? normalizeEnvironment(env.appEnv);
  if (explicit === "self-host") return "production";
  if (explicit) return explicit;
  return "local";
}

export function resolveSentryDeployTarget({
  appEnv,
  vercelEnv,
}: {
  appEnv?: string;
  vercelEnv?: string;
}): string {
  if (vercelEnv?.trim()) return "vercel";
  if (appEnv?.trim() === "self-host" || appEnv?.trim() === "production" || appEnv?.trim() === "staging") return "self-host";
  return "local";
}

/** Matriz de envio: production/preview/staging emitem; local/ci ficam mudos
 *  por padrão pra não sujar o projeto. Debug local explícito reabre a porta. */
export function isSentryEnabled({
  environment,
  forceEnable,
}: {
  environment: string;
  forceEnable?: string;
}): boolean {
  return ["production", "preview", "staging"].includes(environment) || forceEnable === "1";
}

export function scrubSentryEvent<T extends Event>(event: T): T {
  if (event.request?.url) {
    event.request.url = scrubUrl(event.request.url);
  }
  if (typeof event.request?.query_string === "string") {
    event.request.query_string = scrubUrl(event.request.query_string);
  }
  const headers = event.request?.headers;
  if (headers) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === "referer" && typeof headers[key] === "string") {
        headers[key] = scrubUrl(headers[key]);
      }
    }
  }
  if (event.transaction) {
    event.transaction = scrubUrl(event.transaction);
  }
  if (typeof event.message === "string") {
    event.message = scrubUrl(event.message);
  }
  // consoleIntegration (default) joga console.error em breadcrumbs — erros do
  // PostgREST ecoam o input inválido (uuid/token digitado) em data.arguments
  const raw: unknown = event.breadcrumbs;
  const crumbs: Breadcrumb[] = Array.isArray(raw)
    ? raw
    : ((raw as { values?: Breadcrumb[] } | undefined)?.values ?? []);
  for (const crumb of crumbs) {
    if (typeof crumb.message === "string") {
      crumb.message = scrubUrl(crumb.message);
    }
    if (!crumb.data) continue;
    for (const key of Object.keys(crumb.data)) {
      const value = crumb.data[key];
      if (typeof value === "string") {
        crumb.data[key] = scrubUrl(value);
      }
    }
  }
  // mesmo eco de input inválido nas mensagens de exceção
  for (const ex of event.exception?.values ?? []) {
    if (typeof ex.value === "string") {
      ex.value = scrubUrl(ex.value);
    }
  }
  return event;
}

// traceLifecycle 'stream' (default no SDK v11/Next 16): spans saem
// individualmente — beforeSendTransaction é ignorado, então o scrub de path
// também roda no name e nos atributos http/url do span (e dos links). O tipo
// real é StreamedSpanJSON do @sentry/core (não re-exportado pelo nextjs) — a
// assinatura estrutural casa com BeforeSendStreamedSpanCallback.
export function scrubSentrySpan<
  T extends {
    name?: string;
    attributes?: Record<string, unknown>;
    links?: { attributes?: Record<string, unknown> }[];
  },
>(span: T): T {
  if (span.name) {
    span.name = scrubUrl(span.name);
  }
  scrubAttrs(span.attributes);
  for (const link of span.links ?? []) {
    scrubAttrs(link.attributes);
  }
  return span;
}

function scrubAttrs(attrs: Record<string, unknown> | undefined) {
  if (!attrs) return;
  for (const key of Object.keys(attrs)) {
    const value = attrs[key];
    if (typeof value === "string") {
      attrs[key] = scrubUrl(value);
    }
  }
}
