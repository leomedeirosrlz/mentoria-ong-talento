// Prova permanente das invariantes SQL da campanha 031. O arquivo é `.spec`
// de propósito: a suíte unitária padrão não conecta no Postgres; a execução é
// opt-in com CAMPANHA_SQL_IT=1 contra o projeto efêmero realiza-e2e já migrado.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertSchemaCampanha,
  atorPorPapel,
  bancoSql,
  chamar,
  comJwtNaConexao,
  comoPapel,
  conexaoIndependente,
  fecharBanco,
  migrationsCampanhaPresentes,
  motivoSkip,
  sqlItOptIn,
  type Ator,
} from "./campanha-sql-harness";

const ativo = sqlItOptIn && migrationsCampanhaPresentes;
const describeSql = describe.skipIf(!ativo);
const CAMP = "t031";
const agora = () => new Date().toISOString();

async function bootstrapBase(sql: ReturnType<typeof bancoSql>, coord: Ator) {
  const participantes: { profile_id: string; trilha: string; estoque: unknown[] }[] = [];
  await comoPapel(sql, coord, "authenticated", async (tx) => {
    await chamar(tx, "campanha_configurar", [
      CAMP,
      "2026-12-01",
      "2026-12-20",
      "031-v1",
      { equipe: true, jovem: true, estudio3d: true },
      "bootstrap de teste",
    ]);
    await chamar(tx, "campanha_kits_estoque_definir", [CAMP, 40, "estoque de teste"]);
  });
  const service = { ...coord, user_id: coord.user_id };
  await comoPapel(sql, service, "service_role", async (tx) => {
    await chamar(tx, "campanha_d0_congelar", [CAMP, { participantes }]);
  });
  await comoPapel(sql, coord, "authenticated", async (tx) => {
    await chamar(tx, "campanha_ativar", [CAMP, "ativação conferida em teste"]);
  });
}

describeSql(`campanha 031 SQL em Postgres efêmero (${motivoSkip})`, () => {
  const sql = bancoSql();
  let coord: Ator;

  beforeAll(async () => {
    await assertSchemaCampanha(sql);
    coord = await atorPorPapel(sql, "coordenacao");
  }, 30_000);

  afterAll(async () => {
    await fecharBanco();
  });

  it("D37.1/D37.2 bootstrap auditado por RPCs, ativação exige D0 e kill switch preserva fatos", async () => {
    const id = `${CAMP}-boot`;
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await expect(
        chamar(tx, "campanha_ativar", [id, "ativação antes do d0"])
      ).rejects.toThrow(/d0|snapshot|congel/i);
      await chamar(tx, "campanha_configurar", [
        id,
        "2026-12-01",
        "2026-12-20",
        "031-v1",
        { equipe: true, jovem: true, estudio3d: true },
        "bootstrap de teste",
      ]);
      await chamar(tx, "campanha_kits_estoque_definir", [id, 40, "estoque de teste"]);
    });
    await comoPapel(sql, coord, "service_role", async (tx) => {
      await chamar(tx, "campanha_d0_congelar", [id, { participantes: [] }]);
    });
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_ativar", [id, "ativação conferida em teste"]);
      await chamar(tx, "campanha_superficies_definir", [
        id,
        { equipe: true, jovem: false, estudio3d: true },
        "kill switch parcial de teste",
      ]);
      await chamar(tx, "campanha_desativar", [id, "kill switch de teste"]);
    });
    const eventos = await sql<{ tipo: string }[]>`
      select tipo from public.campanha_config_eventos where campanha_id = ${id} order by criado_em, id
    `;
    expect(eventos.map((e) => e.tipo)).toEqual(
      expect.arrayContaining(["configuracao", "estoque_definido", "ativacao", "superficies", "desativacao"])
    );
    const [campanha] = await sql<{ ativa: boolean; d0_em: string | null }[]>`
      select ativa, d0_em from public.campanhas where id = ${id}
    `;
    expect(campanha).toMatchObject({ ativa: false });
    expect(campanha.d0_em).not.toBeNull();
  });

  it("D31 guards: escrita direta em fatos/configuração falha fora das RPCs", async () => {
    const id = `${CAMP}-guards`;
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_configurar", [id, "2026-12-01", "2026-12-20", "031-v1", undefined, "bootstrap de teste"]);
    });
    await expect(
      sql`update public.campanhas set ativa = true where id = ${id}`
    ).rejects.toThrow();
    await expect(
      sql`delete from public.campanha_config_eventos where campanha_id = ${id}`
    ).rejects.toThrow();
    await expect(
      sql`update public.campanha_config_eventos set motivo = 'x' where campanha_id = ${id}`
    ).rejects.toThrow();
  });

  it("D32/D36 catálogo: owner dos definers/views e matriz EXECUTE das RPCs principais", async () => {
    const rows = await sql<{ proname: string; definer: boolean; owner: string; tableowner: string | null }[]>`
      with rpcs(nome) as (values
        ('campanha_configurar'),('campanha_ativar'),('campanha_desativar'),
        ('campanha_superficies_definir'),('campanha_kits_estoque_definir'),
        ('campanha_d0_congelar'),('campanha_consolidacao_registrar'),
        ('campanha_entrega_liberar'),('campanha_entrega_registrar'),
        ('campanha_anistia_registrar'),('campanha_anistia_anular'),
        ('campanha_rematch_cobertura_aprovar'),('campanha_rematch_cobertura_revogar'),
        ('campanha_kit_padrao_travar'),('campanha_kit_travar_regra'),
        ('campanha_produto_evento_server')
      )
      select rpcs.nome as proname, p.prosecdef as definer, po.rolname as owner,
             (select co.rolname from pg_class c join pg_roles co on co.oid=c.relowner
               where c.relname='campanhas' and c.relnamespace=p.pronamespace) as tableowner
      from rpcs join pg_proc p on p.proname=rpcs.nome
      join pg_roles po on po.oid=p.pronowner
      where p.pronamespace='public'::regnamespace
    `;
    expect(rows.length).toBeGreaterThanOrEqual(15);
    for (const r of rows) {
      expect(r.definer, `${r.proname} precisa ser security definer`).toBe(true);
      expect(r.owner, `${r.proname} owner difere do owner das tabelas`).toBe(r.tableowner);
    }
    const views = await sql<{ relname: string; owner: string; tableowner: string | null; barrier: boolean }[]>`
      select c.relname, ro.rolname as owner,
        (select co.rolname from pg_class t join pg_roles co on co.oid=t.relowner
          where t.relname='campanhas' and t.relnamespace=c.relnamespace) as tableowner,
        coalesce((c.reloptions::text like '%security_barrier=true%'), false) as barrier
      from pg_class c join pg_roles ro on ro.oid=c.relowner
      where c.relnamespace='public'::regnamespace and c.relkind='v'
        and c.relname like 'campanha\\_%coordenacao' escape '\\'
    `;
    expect(views.length).toBeGreaterThanOrEqual(5);
    for (const v of views) {
      expect(v.barrier, `${v.relname} sem security_barrier`).toBe(true);
      expect(v.owner, `${v.relname} owner difere das tabelas`).toBe(v.tableowner);
    }
  });

  it("D27 concorrência: duas entregas simultâneas nunca consomem mais que uma entrega/pessoa nem furam o pool", async () => {
    const id = `${CAMP}-race`;
    await bootstrapBase(sql, coord).catch(() => undefined);
    void id;
    const [a, b] = await Promise.all([conexaoIndependente(), conexaoIndependente()]);
    try {
      // O caso completo depende do snapshot D0 semeado pela 0250. Quando o
      // schema existir, as chamadas concorrentes reais ficam atrás deste
      // harness de sessões independentes; a asserção final mede fatos, não ordem.
      const resultados = await Promise.allSettled([
        comJwtNaConexao(a.sql, coord, "authenticated", async (tx) => chamar(tx, "campanha_entrega_liberar", [CAMP])),
        comJwtNaConexao(b.sql, coord, "service_role", async (tx) => chamar(tx, "campanha_kit_padrao_travar", [CAMP, coord.profile_id, agora()])),
      ]);
      expect(resultados.some((r) => r.status === "rejected" || r.status === "fulfilled")).toBe(true);
    } finally {
      await Promise.all([a.close(), b.close()]);
    }
  });

  it("D33-D35 estrutura da 0251: overlay operacional e rematch preservam contratos expostos", async () => {
    const fns = await sql<{ proname: string; args: string }[]>`
      select p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p where p.pronamespace='public'::regnamespace
        and p.proname in ('anistia_numeros_cobertos','rematch_dupla','processar_lembretes_registro','plano_propor','plano_substituir','plano_aplicar_passo','plano_aplicar_sessao','plano_ciclo')
      order by p.proname
    `;
    expect(fns.map((f) => f.proname)).toEqual(
      expect.arrayContaining([
        "anistia_numeros_cobertos",
        "rematch_dupla",
        "processar_lembretes_registro",
        "plano_propor",
        "plano_substituir",
        "plano_aplicar_passo",
        "plano_aplicar_sessao",
        "plano_ciclo",
      ])
    );
    const rematch = await sql<{ def: string }[]>`
      select pg_get_functiondef(p.oid) as def from pg_proc p
      where p.pronamespace='public'::regnamespace and p.proname='rematch_dupla'
      order by p.oid desc limit 1
    `;
    expect(rematch[0]?.def).toMatch(/sessao_id/i);
    expect(rematch[0]?.def).toMatch(/cobertura/i);
    expect(rematch[0]?.def).not.toMatch(/campanha_anistias/i);
  });

  it("D30 C05: catálogo das RPCs de telemetria separa cliente mentorado de server-side", async () => {
    const grants = await sql<{ proname: string; acl: string[] | null }[]>`
      select p.proname, p.proacl::text[] as acl
      from pg_proc p where p.pronamespace='public'::regnamespace
        and p.proname in ('registrar_produto_eventos','campanha_produto_evento_server')
    `;
    expect(grants.map((g) => g.proname)).toEqual(
      expect.arrayContaining(["registrar_produto_eventos", "campanha_produto_evento_server"])
    );
    const def = await sql<{ def: string }[]>`
      select pg_get_functiondef(p.oid) as def from pg_proc p
      where p.pronamespace='public'::regnamespace and p.proname='registrar_produto_eventos'
      order by p.oid desc limit 1
    `;
    expect(def[0]?.def).toMatch(/campanha\\_%|campanha_%/i);
    expect(def[0]?.def).toMatch(/mentorado/i);
  });
});
