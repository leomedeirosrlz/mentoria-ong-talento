// Harness opt-in da prova SQL da campanha. Ele nunca reseta nem aplica
// migration: só fala com o Postgres efêmero já montado pelo fluxo aprovado.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

export type Sql = ReturnType<typeof postgres>;
export type Row = Record<string, unknown>;

const ROOT = process.cwd();
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const CONFIG = path.join(ROOT, "supabase", "config.toml");

function migrationExiste(numero: string): boolean {
  return readdirSync(MIGRATIONS).some((f) => f.startsWith(`${numero}_`) && f.endsWith(".sql"));
}

export const migrationsCampanhaPresentes =
  migrationExiste("0250") && migrationExiste("0251");
export const sqlItOptIn = process.env.CAMPANHA_SQL_IT === "1";
export const motivoSkip = !sqlItOptIn
  ? "defina CAMPANHA_SQL_IT=1 para rodar a prova SQL opt-in"
  : "migrations 0250/0251 ainda não existem no ledger";

function portaDbEfemera(): number {
  const cfg = readFileSync(CONFIG, "utf8");
  const project = cfg.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  const dbSection = cfg.match(/\[db\][\s\S]*?(?=\n\[|$)/)?.[0] ?? "";
  const port = Number(dbSection.match(/^port\s*=\s*(\d+)/m)?.[1]);
  if (project !== "realiza-e2e" || port !== 55322)
    throw new Error(`alvo SQL recusado: supabase/config.toml não é o efêmero realiza-e2e em 55322 (project=${project}, db=${port})`);
  return port;
}

let client: Sql | null = null;
export function bancoSql(): Sql {
  if (client) return client;
  const url = new URL(process.env.CAMPANHA_SQL_DATABASE_URL ?? `postgresql://postgres:postgres@127.0.0.1:${portaDbEfemera()}/postgres`);
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || Number(url.port) !== portaDbEfemera())
    throw new Error(`alvo SQL recusado: só o Postgres efêmero local ${ portaDbEfemera() } pode receber esta prova`);
  client = postgres(url.toString(), { max: 8, prepare: false });
  return client;
}

export async function fecharBanco(): Promise<void> {
  if (client) await client.end({ timeout: 2 });
  client = null;
}

const TABELAS = [
  "campanhas",
  "campanha_config_eventos",
  "campanha_participantes",
  "campanha_estoque",
  "campanha_pontos",
  "campanha_anistias",
  "campanha_rematch_coberturas",
  "campanha_entregas",
  "campanha_entrega_eventos",
] as const;

const RPCS = [
  "campanha_configurar",
  "campanha_ativar",
  "campanha_desativar",
  "campanha_superficies_definir",
  "campanha_kits_estoque_definir",
  "campanha_d0_congelar",
  "campanha_consolidacao_registrar",
  "campanha_entrega_liberar",
  "campanha_entrega_registrar",
  "campanha_anistia_registrar",
  "campanha_anistia_anular",
  "campanha_rematch_cobertura_aprovar",
  "campanha_rematch_cobertura_revogar",
  "campanha_kit_padrao_travar",
  "campanha_kit_travar_regra",
  "campanha_produto_evento_server",
  "anistia_numeros_cobertos",
] as const;

export async function assertSchemaCampanha(sql: Sql): Promise<void> {
  const rows = await sql<{ nome: string; ok: boolean }[]>`
    select tabela.nome, to_regclass(format('public.%I', tabela.nome))::text is not null as ok
    from (values ${sql(TABELAS.map((nome) => [nome]))}) as tabela(nome)
  `;
  const faltandoTabelas = rows.filter((r) => !r.ok).map((r) => r.nome);
  const fns = await sql<{ proname: string }[]>`
    select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and proname = any(${RPCS as readonly string[]})
  `;
  const presentes = new Set(fns.map((r) => r.proname));
  const faltandoRpcs = RPCS.filter((r) => !presentes.has(r));
  if (faltandoTabelas.length || faltandoRpcs.length) {
    throw new Error(
      `schema 0250/0251 ausente/incompleto no Postgres efêmero; tabelas faltando: ${faltandoTabelas.join(", ") || "nenhuma"}; RPCs faltando: ${faltandoRpcs.join(", ") || "nenhuma"}. Aplique as migrations pelo fluxo do lead e rode de novo.`
    );
  }
}

export async function chamar<T extends Row = Row>(
  sql: Sql,
  fn: string,
  args: readonly unknown[] = []
): Promise<T[]> {
  const params = args.map((_, i) => `$${i + 1}`).join(",");
  return sql.unsafe<T[]>(`select public.${fn}(${params}) as resultado`, [...args] as never[]);
}

export type Ator = { profile_id: string; user_id: string; role: string };

export async function atorPorPapel(sql: Sql, role: string): Promise<Ator> {
  const [r] = await sql<Ator[]>`
    select id as profile_id, user_id, role::text
    from public.profiles
    where role::text = ${role} and user_id is not null and ativo
    order by created_at nulls last, id
    limit 1
  `;
  if (!r) throw new Error(`fixture SQL sem profile ativo/autenticado para papel ${role}`);
  return r;
}

export async function comoPapel<T>(
  sql: Sql,
  ator: Ator,
  papelJwt: "authenticated" | "service_role",
  fn: (tx: Sql) => Promise<T>
): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role ${papelJwt}`);
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: ator.user_id, role: papelJwt })}, true)`;
    return fn(tx as unknown as Sql);
  });
}

export async function sqlDireto<T>(sql: Sql, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => fn(tx as unknown as Sql));
}

export async function conexaoIndependente(): Promise<{ sql: Sql; close: () => Promise<void> }> {
  const url = new URL(process.env.CAMPANHA_SQL_DATABASE_URL ?? `postgresql://postgres:postgres@127.0.0.1:${portaDbEfemera()}/postgres`);
  const conn = postgres(url.toString(), { max: 1, prepare: false });
  return { sql: conn, close: () => conn.end({ timeout: 2 }) };
}

export async function comJwtNaConexao<T>(
  sql: Sql,
  ator: Ator,
  papelJwt: "authenticated" | "service_role",
  fn: (tx: Sql) => Promise<T>
): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role ${papelJwt}`);
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: ator.user_id, role: papelJwt })}, true)`;
    return fn(tx as unknown as Sql);
  });
}

