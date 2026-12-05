// Guarda de alvo dos fluxos que escrevem ou resetam Supabase local/remoto.
// Fail-closed: URL local sem configuração efêmera inequívoca é tratada como o
// stack persistente realiza.vc e aborta antes de qualquer write.

import { readFileSync } from "node:fs";
import path from "node:path";

export const PROD_REF = "yhjzmxleotahijinjepl";
export const STAGING_REF = "onkosatlcvircdrfgyzq";
export const PERSISTENT_PROJECT_ID = "realiza.vc";
export const EPHEMERAL_PROJECT_ID = "realiza-e2e";
export const PERSISTENT_SHADOW_PORT = 54320;
export const PERSISTENT_API_PORT = 54321;
export const PERSISTENT_DB_PORT = 54322;
export const PERSISTENT_STUDIO_PORT = 54323;
export const PERSISTENT_SMTP_PORT = 54324;
export const PERSISTENT_ANALYTICS_PORT = 54327;

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function defaultConfigPath(cwd = process.cwd()) {
  return path.join(cwd, "supabase", "config.toml");
}

export function parseSupabaseConfig(text) {
  let section = "";
  const out = { projectId: null, ports: {} };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      section = sectionMatch[1];
      continue;
    }
    const stringMatch = line.match(/^([A-Za-z0-9_]+)\s*=\s*"([^"]*)"/);
    const numberMatch = line.match(/^([A-Za-z0-9_]+)\s*=\s*(\d+)\b/);
    if (!section && stringMatch?.[1] === "project_id") out.projectId = stringMatch[2];
    if (section === "api" && numberMatch?.[1] === "port") out.ports.api = Number(numberMatch[2]);
    if (section === "db" && numberMatch?.[1] === "port") out.ports.db = Number(numberMatch[2]);
    if (section === "db" && numberMatch?.[1] === "shadow_port") out.ports.shadow = Number(numberMatch[2]);
    if (section === "studio" && numberMatch?.[1] === "port") out.ports.studio = Number(numberMatch[2]);
    if (section === "local_smtp" && numberMatch?.[1] === "port") out.ports.smtp = Number(numberMatch[2]);
    if (section === "analytics" && numberMatch?.[1] === "port") out.ports.analytics = Number(numberMatch[2]);
  }
  return out;
}

export function loadSupabaseConfig(configPath = defaultConfigPath()) {
  try {
    return parseSupabaseConfig(readFileSync(configPath, "utf8"));
  } catch {
    return { projectId: null, ports: {} };
  }
}

function fail(kind, reason) {
  return { ok: false, kind, reason };
}

function pass(kind, detail = {}) {
  return { ok: true, kind, ...detail };
}

function parseUrl(rawUrl) {
  try {
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function isLocalUrl(url) {
  return LOCAL_HOSTS.has(url.hostname);
}

function portOf(url) {
  if (url.port) return Number(url.port);
  return url.protocol === "https:" ? 443 : 80;
}

function persistentOverride(env) {
  return env.ALLOW_REALIZA_VC_RESET === "1";
}

function ciRunner(env) {
  return env.CI === "true" || env.CI === "1" || env.GITHUB_ACTIONS === "true";
}

export function inspectSeedTarget(rawUrl, { configPath = defaultConfigPath(), env = process.env } = {}) {
  if (!rawUrl) return fail("missing", "E2E_SUPABASE_URL ausente; alvo ambíguo");
  const url = parseUrl(rawUrl);
  if (!url || !/^https?:$/.test(url.protocol)) return fail("invalid", "E2E_SUPABASE_URL inválida; alvo ambíguo");

  const host = url.hostname.toLowerCase();
  if (host === `${PROD_REF}.supabase.co` || rawUrl.includes(PROD_REF)) {
    return fail("production", "E2E_SUPABASE_URL aponta para produção");
  }
  if (url.href === `https://${STAGING_REF}.supabase.co/`) return pass("staging");
  if (!isLocalUrl(url)) {
    return fail("unknown-remote", "host remoto não reconhecido; só a URL canônica do staging aprovado ou localhost efêmero podem receber seed");
  }

  const port = portOf(url);
  if (persistentOverride(env) && port === PERSISTENT_API_PORT) {
    return pass("persistent-override", { projectId: PERSISTENT_PROJECT_ID, port });
  }

  const config = loadSupabaseConfig(configPath);
  if (!config.projectId) return fail("ambiguous-config", "supabase/config.toml sem project_id; alvo local ambíguo");
  if (!config.ports.api) return fail("ambiguous-config", "supabase/config.toml sem [api].port; alvo local ambíguo");
  if (port !== config.ports.api) {
    return fail("port-mismatch", `URL local usa porta ${port}, mas o projeto ${config.projectId} expõe ${config.ports.api}; seed recusado`);
  }
  if (config.projectId === PERSISTENT_PROJECT_ID) {
    return fail("persistent-local", "config aponta para o stack persistente realiza.vc; seed recusado sem ALLOW_REALIZA_VC_RESET=1");
  }
  if (ciRunner(env)) return pass("ci-ephemeral", { projectId: config.projectId, port });
  return pass("local-ephemeral", { projectId: config.projectId, port });
}

export function assertSafeSeedTarget(rawUrl, options = {}) {
  const target = inspectSeedTarget(rawUrl, options);
  if (!target.ok) throw new Error(`alvo Supabase inseguro para seed: ${target.reason}`);
  return target;
}

export function inspectResetConfig({ configPath = defaultConfigPath(), env = process.env } = {}) {
  const config = loadSupabaseConfig(configPath);
  if (!config.projectId) return fail("ambiguous-config", "supabase/config.toml sem project_id; reset recusado");
  if (!config.ports.api || !config.ports.db) return fail("ambiguous-config", "supabase/config.toml sem portas [api]/[db]; reset recusado");
  if (config.projectId === PERSISTENT_PROJECT_ID) {
    if (persistentOverride(env)) return pass("persistent-override", { projectId: config.projectId });
    return fail("persistent-local", "config aponta para o stack persistente realiza.vc; reset recusado sem ALLOW_REALIZA_VC_RESET=1");
  }
  const effectivePorts = {
    shadow: config.ports.shadow ?? PERSISTENT_SHADOW_PORT,
    api: config.ports.api,
    db: config.ports.db,
    studio: config.ports.studio ?? PERSISTENT_STUDIO_PORT,
    smtp: config.ports.smtp ?? PERSISTENT_SMTP_PORT,
    analytics: config.ports.analytics ?? PERSISTENT_ANALYTICS_PORT,
  };
  const persistentPorts = new Set([
    PERSISTENT_SHADOW_PORT,
    PERSISTENT_API_PORT,
    PERSISTENT_DB_PORT,
    PERSISTENT_STUDIO_PORT,
    PERSISTENT_SMTP_PORT,
    PERSISTENT_ANALYTICS_PORT,
  ]);
  if (Object.values(effectivePorts).some((port) => persistentPorts.has(port))) {
    return fail("persistent-ports", "projeto efêmero não pode reutilizar nem omitir portas cujo default colide com o stack persistente realiza.vc");
  }
  const detail = { projectId: config.projectId, apiPort: config.ports.api, dbPort: config.ports.db };
  return ciRunner(env) ? pass("ci-ephemeral", detail) : pass("local-ephemeral", detail);
}

export function assertSafeResetConfig(options = {}) {
  const target = inspectResetConfig(options);
  if (!target.ok) throw new Error(`alvo Supabase inseguro para reset: ${target.reason}`);
  return target;
}
