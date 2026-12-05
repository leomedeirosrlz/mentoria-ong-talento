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

function urlBancoEfemero(): URL {
  const url = new URL(process.env.CAMPANHA_SQL_DATABASE_URL ?? `postgresql://postgres:postgres@127.0.0.1:${portaDbEfemera()}/postgres`);
  if (!["127.0.0.1", "localhost", "::1"].includes(url.hostname) || Number(url.port) !== portaDbEfemera())
    throw new Error(`alvo SQL recusado: só o Postgres efêmero local ${portaDbEfemera()} pode receber esta prova`);
  return url;
}

let client: Sql | null = null;
export function bancoSql(): Sql {
  if (client) return client;
  client = postgres(urlBancoEfemero().toString(), { max: 8, prepare: false });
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
  "campanha_kits_estoque",
] as const;

type RpcDef = {
  nome: string;
  assinatura: string;
  tipos: readonly string[];
};

// Assinaturas finais de 0250. `to_regprocedure` confirma o texto exato no
// catálogo; `tipos` também tipa os placeholders das chamadas do harness para
// jsonb/timestamptz/smallint[] não dependerem de coerção implícita.
const RPC_DEFS: readonly RpcDef[] = [
  { nome: "campanha_configurar", assinatura: "public.campanha_configurar(text,date,date,text,jsonb,text)", tipos: ["text", "date", "date", "text", "jsonb", "text"] },
  { nome: "campanha_ativar", assinatura: "public.campanha_ativar(text,text)", tipos: ["text", "text"] },
  { nome: "campanha_desativar", assinatura: "public.campanha_desativar(text,text)", tipos: ["text", "text"] },
  { nome: "campanha_superficies_definir", assinatura: "public.campanha_superficies_definir(text,jsonb,text)", tipos: ["text", "jsonb", "text"] },
  { nome: "campanha_kits_estoque_definir", assinatura: "public.campanha_kits_estoque_definir(text,integer,text)", tipos: ["text", "integer", "text"] },
  { nome: "campanha_d0_congelar", assinatura: "public.campanha_d0_congelar(text,jsonb)", tipos: ["text", "jsonb"] },
  { nome: "campanha_consolidacao_registrar", assinatura: "public.campanha_consolidacao_registrar(text,timestamptz)", tipos: ["text", "timestamptz"] },
  { nome: "campanha_entrega_liberar", assinatura: "public.campanha_entrega_liberar(text)", tipos: ["text"] },
  { nome: "campanha_entrega_previa_separacao", assinatura: "public.campanha_entrega_previa_separacao(text)", tipos: ["text"] },
  { nome: "campanha_entrega_registrar", assinatura: "public.campanha_entrega_registrar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_entrega_rebaixar", assinatura: "public.campanha_entrega_rebaixar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_entrega_rebaixamento_reverter", assinatura: "public.campanha_entrega_rebaixamento_reverter(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_entrega_desbloquear", assinatura: "public.campanha_entrega_desbloquear(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_entrega_ajuste_registrar", assinatura: "public.campanha_entrega_ajuste_registrar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_entrega_ajuste_encerrar", assinatura: "public.campanha_entrega_ajuste_encerrar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_anistia_previa", assinatura: "public.campanha_anistia_previa(uuid)", tipos: ["uuid"] },
  { nome: "campanha_anistia_registrar", assinatura: "public.campanha_anistia_registrar(uuid,integer,boolean,text,text)", tipos: ["uuid", "integer", "boolean", "text", "text"] },
  { nome: "campanha_anistia_anular", assinatura: "public.campanha_anistia_anular(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_kit_contestar", assinatura: "public.campanha_kit_contestar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_kit_contestacao_rejeitar", assinatura: "public.campanha_kit_contestacao_rejeitar(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_rematch_cobertura_aprovar", assinatura: "public.campanha_rematch_cobertura_aprovar(uuid,uuid,smallint[],text)", tipos: ["uuid", "uuid", "smallint[]", "text"] },
  { nome: "campanha_rematch_cobertura_revogar", assinatura: "public.campanha_rematch_cobertura_revogar(uuid,text)", tipos: ["uuid", "text"] },
  { nome: "campanha_excecao_conceder", assinatura: "public.campanha_excecao_conceder(text,uuid,text)", tipos: ["text", "uuid", "text"] },
  { nome: "campanha_kit_padrao_travar", assinatura: "public.campanha_kit_padrao_travar(text,uuid,timestamptz)", tipos: ["text", "uuid", "timestamptz"] },
  { nome: "campanha_kit_travar_regra", assinatura: "public.campanha_kit_travar_regra(text,uuid,timestamptz)", tipos: ["text", "uuid", "timestamptz"] },
  { nome: "campanha_ponto_creditar", assinatura: "public.campanha_ponto_creditar(text,uuid,text,smallint,text,timestamptz)", tipos: ["text", "uuid", "text", "smallint", "text", "timestamptz"] },
  { nome: "campanha_pontos_creditar_lote", assinatura: "public.campanha_pontos_creditar_lote(text,jsonb)", tipos: ["text", "jsonb"] },
  { nome: "campanha_produto_evento_server", assinatura: "public.campanha_produto_evento_server(uuid,text,text,jsonb,timestamptz)", tipos: ["uuid", "text", "text", "jsonb", "timestamptz"] },
  { nome: "registrar_produto_eventos", assinatura: "public.registrar_produto_eventos(jsonb)", tipos: ["jsonb"] },
  { nome: "anistia_numeros_cobertos", assinatura: "public.anistia_numeros_cobertos(uuid)", tipos: ["uuid"] },
  { nome: "anistia_cobertura", assinatura: "public.anistia_cobertura(uuid)", tipos: ["uuid"] },
] as const;

export const RPCS = RPC_DEFS.map((r) => r.nome);
const RPC_POR_NOME = new Map(RPC_DEFS.map((r) => [r.nome, r]));

export async function assertSchemaCampanha(sql: Sql): Promise<void> {
  const faltandoTabelas: string[] = [];
  for (const nome of TABELAS) {
    const [row] = await sql<{ ok: boolean }[]>`select to_regclass(${`public.${nome}`}) is not null as ok`;
    if (!row?.ok) faltandoTabelas.push(nome);
  }

  const faltandoRpcs: string[] = [];
  for (const rpc of RPC_DEFS) {
    const [row] = await sql<{ ok: boolean }[]>`select to_regprocedure(${rpc.assinatura}) is not null as ok`;
    if (!row?.ok) faltandoRpcs.push(rpc.assinatura.replace(/^public\./, ""));
  }

  const [pkEstoque] = await sql<{ def: string | null }[]>`
    select pg_get_constraintdef(c.oid) as def
    from pg_constraint c
    where c.conrelid = to_regclass('public.campanha_estoque') and c.contype = 'p'
  `;
  const pkEstoqueOk = pkEstoque?.def?.replace(/\s+/g, " ").includes(
    "PRIMARY KEY (campanha_id, profile_id, dupla_id, numero)"
  ) === true;
  if (!pkEstoqueOk) faltandoTabelas.push("campanha_estoque(pk por participante)");

  if (faltandoTabelas.length || faltandoRpcs.length) {
    throw new Error(
      `schema 0250/0251 ausente/incompleto no Postgres efêmero; tabelas faltando: ${faltandoTabelas.join(", ") || "nenhuma"}; RPCs faltando: ${faltandoRpcs.join(", ") || "nenhuma"}. Aplique as migrations pelo fluxo do lead e rode de novo.`
    );
  }
}

function prepararChamada(fn: string, args: readonly unknown[]): { texto: string; valores: unknown[] } {
  const def = RPC_POR_NOME.get(fn);
  if (!def) throw new Error(`RPC ${fn} não está na lista auditada do harness`);
  if (args.length > def.tipos.length)
    throw new Error(`RPC ${fn} recebeu ${args.length} argumentos; assinatura final tem ${def.tipos.length}`);
  const params = args.map((arg, i) => {
    if (arg === undefined)
      throw new Error(`RPC ${fn}: argumento ${i + 1} undefined; omita só usando chamada dedicada ou passe null explícito`);
    return `$${i + 1}::${def.tipos[i]}`;
  });
  const valores = args.map((arg, i) => {
    const tipo = def.tipos[i];
    if (tipo === "timestamptz" && arg instanceof Date) return arg.toISOString();
    return arg;
  });
  return { texto: params.join(","), valores };
}

export async function chamar<T extends Row = Row>(
  sql: Sql,
  fn: string,
  args: readonly unknown[] = []
): Promise<T[]> {
  const call = prepararChamada(fn, args);
  return sql.unsafe<T[]>(`select public.${fn}(${call.texto}) as resultado`, call.valores as never[]);
}

export async function chamarTabela<T extends Row = Row>(
  sql: Sql,
  fn: string,
  args: readonly unknown[] = []
): Promise<T[]> {
  const call = prepararChamada(fn, args);
  return sql.unsafe<T[]>(`select * from public.${fn}(${call.texto})`, call.valores as never[]);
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
  const conn = postgres(urlBancoEfemero().toString(), { max: 1, prepare: false });
  return { sql: conn, close: () => conn.end({ timeout: 2 }) };
}

// Lock server-wide das provas SQL da campanha: pg_advisory_lock de sessão em
// conexão dedicada atravessa workers e processos porque vive no Postgres do
// efêmero. Toda spec que ativa campanha passa por aqui — a constraint
// campanhas_uma_ativa_uk é global, então a posse da vaga precisa ser exclusiva
// por construção, não por disciplina de quem chama o runner. Se o processo
// morrer, o fechamento da conexão devolve o lock sozinho.
const CHAVE_LOCK_CAMPANHAS = 731031;

export type LockCampanhas = { liberar: () => Promise<void> };

export async function adquirirLockCampanhas(): Promise<LockCampanhas> {
  const conn = postgres(urlBancoEfemero().toString(), { max: 1, prepare: false });
  await conn`select pg_advisory_lock(${CHAVE_LOCK_CAMPANHAS})`;
  let solto = false;
  return {
    liberar: async () => {
      if (solto) return;
      solto = true;
      try {
        await conn`select pg_advisory_unlock(${CHAVE_LOCK_CAMPANHAS})`;
      } finally {
        await conn.end({ timeout: 2 });
      }
    },
  };
}

export async function campanhasAtivasIds(sql: Sql): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    select id from public.campanhas where ativa
  `;
  return rows.map((r) => r.id);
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
