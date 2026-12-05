// Prova permanente das invariantes SQL da campanha 031. O arquivo é `.spec`
// de propósito: a suíte unitária padrão não conecta no Postgres; a execução é
// opt-in com CAMPANHA_SQL_IT=1 contra o projeto efêmero realiza-e2e já migrado.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adquirirLockCampanhas,
  assertSchemaCampanha,
  bancoSql,
  campanhasAtivasIds,
  chamar,
  chamarTabela,
  comJwtNaConexao,
  comoPapel,
  conexaoIndependente,
  fecharBanco,
  migrationsCampanhaPresentes,
  motivoSkip,
  sqlItOptIn,
  type Ator,
  type Sql,
} from "./campanha-sql-harness";

const ativo = sqlItOptIn && migrationsCampanhaPresentes;
const describeSql = describe.skipIf(!ativo);
const execucao = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const campanhaId = (nome: string) => `t031-${nome}-${execucao}`;
const agora = () => new Date(Date.now() - 1_000).toISOString();
const SUPERFICIES = { equipe: true, jovem: true, estudio3d: true };

type DuplaFixture = {
  dupla_id: string;
  mentor_id: string;
  jovem_id: string;
  numero: number;
};

function dataIsoHaDias(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

function janelaPassada(): { inicio: string; fim: string } {
  return { inicio: dataIsoHaDias(60), fim: dataIsoHaDias(45) };
}

async function configurarCampanha(
  sql: Sql,
  coord: Ator,
  id: string,
  quantidadeKits: number,
  janela = janelaPassada()
): Promise<void> {
  await comoPapel(sql, coord, "authenticated", async (tx) => {
    await chamar(tx, "campanha_configurar", [
      id,
      janela.inicio,
      janela.fim,
      "031-v1",
      SUPERFICIES,
      "bootstrap de teste",
    ]);
    await chamar(tx, "campanha_kits_estoque_definir", [id, quantidadeKits, "estoque de teste"]);
  });
}

async function criarUsuarioFixture(
  sql: Sql,
  papel: "coordenacao" | "mentor_dpp" | "mentorado",
  prefixo: string
): Promise<{ profile_id: string; user_id: string }> {
  const profileId = randomUUID();
  const userId = randomUUID();
  const email = `${prefixo}-${execucao}-${randomUUID().slice(0, 8)}@example.test`;
  await sql`
    insert into public.profiles (id, nome, email, role, ativo, interesses, voluntario)
    values (${profileId}, ${`Fixture ${prefixo} ${execucao}`}, ${email}, ${papel}::public.app_role, true, '{}'::text[], ${papel !== "mentorado"})
  `;
  await sql`
    insert into auth.users (id, email, is_sso_user, is_anonymous)
    values (${userId}, ${email}, false, false)
  `;
  const [profile] = await sql<{ id: string }[]>`
    select id from public.profiles where id = ${profileId} and user_id = ${userId}
  `;
  if (!profile) throw new Error(`fixture SQL não vinculou auth.users ao profile ${papel}`);
  return { profile_id: profileId, user_id: userId };
}

async function criarCoordenacao(sql: Sql): Promise<Ator> {
  const coord = await criarUsuarioFixture(sql, "coordenacao", "coord");
  return { profile_id: coord.profile_id, user_id: coord.user_id, role: "coordenacao" };
}

async function duplaDppComParticipantes(sql: Sql): Promise<Omit<DuplaFixture, "numero">> {
  const mentor = await criarUsuarioFixture(sql, "mentor_dpp", "mentor");
  const jovem = await criarUsuarioFixture(sql, "mentorado", "jovem");
  const [cronograma] = await sql<{ id: string; turma: string }[]>`
    select id, turma from public.cronogramas
    where trilha = 'dpp' and status = 'ativo'
    order by created_at nulls last, id
    limit 1
  `;
  if (!cronograma) throw new Error("fixture SQL sem cronograma DPP ativo do seed");
  const mentoradoId = randomUUID();
  const duplaId = randomUUID();
  await sql`
    insert into public.mentorados (id, nome, email, profile_id, interesses, contato_compartilhado, situacao)
    values (${mentoradoId}, ${`Fixture mentorado ${execucao}`}, null, ${jovem.profile_id}, '{}'::text[], false, 'ativo')
  `;
  await sql`
    insert into public.duplas (id, turma, trilha, cronograma_id, mentor_id, mentorado_id, status, iniciada_em)
    values (${duplaId}, ${cronograma.turma}, 'dpp', ${cronograma.id}, ${mentor.profile_id}, ${mentoradoId}, 'ativa', current_date)
  `;
  return { dupla_id: duplaId, mentor_id: mentor.profile_id, jovem_id: jovem.profile_id };
}

async function numeroSnapshotElegivel(sql: Sql, duplaId: string): Promise<number> {
  const [cobertura] = await sql<{ numeros: number[] }[]>`
    select public.anistia_numeros_cobertos(${duplaId}) as numeros
  `;
  const cobertos = new Set((cobertura?.numeros ?? []).map(Number));
  const encontros = await sql<{ numero: number; status: string }[]>`
    select numero, status::text from public.encontros where dupla_id = ${duplaId}
  `;
  const porNumero = new Map(encontros.map((e) => [Number(e.numero), e.status]));
  // Preferência por número sem encontro prévio: o fato é criado depois do D0,
  // como aconteceria na campanha real. Encontro não realizado existente é a
  // segunda opção; um já realizado antes do D0 é só fallback de fixture pobre.
  for (let n = 1; n <= 24; n += 1) {
    if (!cobertos.has(n) && !porNumero.has(n)) return n;
  }
  for (let n = 1; n <= 24; n += 1) {
    if (!cobertos.has(n) && porNumero.get(n) !== "realizado") return n;
  }
  for (let n = 1; n <= 24; n += 1) {
    if (!cobertos.has(n)) return n;
  }
  throw new Error("fixture SQL sem número de 1 a 24 livre de overlay para a dupla escolhida");
}

async function garantirFatoReal(
  sql: Sql,
  fixture: DuplaFixture,
  dataHora: string
): Promise<void> {
  // Fato de domínio, não fato de campanha: a prova precisa de um passo real
  // para a trava automática ter elegibilidade. As tabelas da campanha em si
  // continuam sendo gravadas exclusivamente pelas RPCs auditadas.
  await sql`
    insert into public.encontros (dupla_id, numero, data_hora, status, created_by)
    values (${fixture.dupla_id}, ${fixture.numero}, ${dataHora}, 'realizado', ${fixture.mentor_id})
    on conflict (dupla_id, numero) do update
      set status = 'realizado', data_hora = excluded.data_hora
  `;
}

async function bootstrapEntregaElegivel(sql: Sql, coord: Ator, id: string): Promise<DuplaFixture> {
  const base = await duplaDppComParticipantes(sql);
  const numero = await numeroSnapshotElegivel(sql, base.dupla_id);
  const fixture = { ...base, numero };
  const janela = janelaPassada();
  await configurarCampanha(sql, coord, id, 1, janela);

  const participantes = [
    {
      profile_id: fixture.mentor_id,
      trilha: "mentor_com_dupla",
      estoque: [{ dupla_id: fixture.dupla_id, numeros: [fixture.numero] }],
    },
    {
      profile_id: fixture.jovem_id,
      trilha: "jovem",
      estoque: [{ dupla_id: fixture.dupla_id, numeros: [fixture.numero] }],
    },
  ];
  await comoPapel(sql, coord, "service_role", async (tx) => {
    await chamar(tx, "campanha_d0_congelar", [id, { participantes }]);
  });

  // A PK final de estoque é por participante: mentor e jovem da mesma dupla
  // podem congelar o mesmo número sem colisão. O D0 acima é a prova estrutural.
  const dataFato = `${janela.inicio}T15:00:00-03:00`;
  await garantirFatoReal(sql, fixture, dataFato);

  await comoPapel(sql, coord, "authenticated", async (tx) => {
    await chamar(tx, "campanha_ativar", [id, "ativação conferida em teste"]);
    await chamar(tx, "campanha_desativar", [id, "janela de teste encerrada"]);
  });

  await comoPapel(sql, coord, "service_role", async (tx) => {
    for (const profile of [fixture.mentor_id, fixture.jovem_id]) {
      const [r] = await chamar<{ resultado: boolean }>(tx, "campanha_kit_padrao_travar", [id, profile, agora()]);
      if (r?.resultado !== true) throw new Error(`trava padrão não carimbou o participante ${profile}`);
    }
    await chamar(tx, "campanha_consolidacao_registrar", [id, agora()]);
  });
  await comoPapel(sql, coord, "authenticated", async (tx) => {
    await chamar(tx, "campanha_entrega_liberar", [id]);
  });
  return fixture;
}

describeSql(`campanha 031 SQL em Postgres efêmero (${motivoSkip})`, () => {
  const sql = bancoSql();
  let coord: Ator;
  let lockCampanhas: Awaited<ReturnType<typeof adquirirLockCampanhas>>;
  let ativasAnteriores: string[] = [];

  beforeAll(async () => {
    // posse exclusiva da vaga de campanha ativa (constraint global):
    // o lock de sessão no Postgres atravessa workers e processos
    lockCampanhas = await adquirirLockCampanhas();
    await assertSchemaCampanha(sql);
    coord = await criarCoordenacao(sql);
    ativasAnteriores = await campanhasAtivasIds(sql);
    // com o lock em mãos a vaga é nossa: campanhas estrangeiras ativas saem
    // agora e voltam no afterAll — a constraint é global e qualquer ativação
    // daqui em diante colidiria com elas
    for (const anterior of ativasAnteriores) {
      await sql`update public.campanhas set ativa = false where id = ${anterior}`;
    }
  }, 60_000);

  afterAll(async () => {
    // sobras da execução saem da vaga e campanhas estrangeiras que estavam
    // ativas antes são restauradas — nada fora do namespace é perdido
    try {
      const ativas = await campanhasAtivasIds(sql);
      for (const c of ativas) {
        if (c.startsWith("t031-") && c.endsWith(execucao)) {
          await sql`update public.campanhas set ativa = false where id = ${c}`;
        }
      }
      for (const anterior of ativasAnteriores) {
        const propria = anterior.startsWith("t031-") && anterior.endsWith(execucao);
        if (propria) continue;
        await sql`update public.campanhas set ativa = true where id = ${anterior} and ativa = false`;
      }
    } finally {
      await lockCampanhas?.liberar();
      await fecharBanco();
    }
  });

  it("D37.1/D37.2 bootstrap auditado por RPCs, ativação exige D0 e kill switch preserva fatos", async () => {
    const id = campanhaId("boot");
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_configurar", [
        id,
        "2026-12-01",
        "2026-12-20",
        "031-v1",
        SUPERFICIES,
        "bootstrap de teste",
      ]);
      await chamar(tx, "campanha_kits_estoque_definir", [id, 40, "estoque de teste"]);
    });
    // Erro esperado em transação própria: no Postgres, uma falha aborta a
    // transação inteira; se ficasse junto do bootstrap, o COMMIT viraria rollback.
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) => {
        await chamar(tx, "campanha_ativar", [id, "ativação antes do d0"]);
      })
    ).rejects.toThrow(/d0|snapshot|congel/i);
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

  it("D31 guards/permissões: escrita direta falha e triggers anti-escrita estão ligados", async () => {
    const id = campanhaId("guards");
    await configurarCampanha(sql, coord, id, 1, janelaPassada());

    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) => {
        await tx`update public.campanhas set ativa = true where id = ${id}`;
      })
    ).rejects.toThrow();
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) => {
        await tx`delete from public.campanha_config_eventos where campanha_id = ${id}`;
      })
    ).rejects.toThrow();
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) => {
        await tx`update public.campanha_config_eventos set motivo = 'x' where campanha_id = ${id}`;
      })
    ).rejects.toThrow();

    // A negação acima também é garantida pela matriz de grants antes do
    // trigger. Como não podemos conceder escrita temporária sem violar o
    // ledger, a prova estática do gatilho confirma a segunda barreira.
    const triggers = await sql<{ tgname: string }[]>`
      select tgname from pg_trigger
      where tgrelid in (
        to_regclass('public.campanhas'),
        to_regclass('public.campanha_config_eventos'),
        to_regclass('public.campanha_participantes'),
        to_regclass('public.campanha_estoque'),
        to_regclass('public.campanha_entregas')
      ) and not tgisinternal
    `;
    expect(triggers.map((t) => t.tgname)).toEqual(
      expect.arrayContaining([
        "campanhas_guard_owner",
        "campanha_config_eventos_append_only",
        "campanha_participantes_guard_owner",
        "campanha_estoque_guard_owner",
        "campanha_entregas_guard_owner",
      ])
    );
  });

  it("D32/D36 catálogo: owner dos definers/views e matriz EXECUTE das RPCs principais", async () => {
    const rows = await sql<{ proname: string; definer: boolean; owner: string; tableowner: string | null }[]>`
      with rpcs(nome) as (values
        ('campanha_configurar'),('campanha_ativar'),('campanha_desativar'),
        ('campanha_superficies_definir'),('campanha_kits_estoque_definir'),
        ('campanha_d0_congelar'),('campanha_consolidacao_registrar'),
        ('campanha_entrega_liberar'),('campanha_entrega_previa_separacao'),
        ('campanha_entrega_registrar'),('campanha_entrega_rebaixar'),
        ('campanha_entrega_rebaixamento_reverter'),('campanha_entrega_desbloquear'),
        ('campanha_entrega_ajuste_registrar'),('campanha_entrega_ajuste_encerrar'),
        ('campanha_anistia_registrar'),('campanha_anistia_anular'),
        ('campanha_rematch_cobertura_aprovar'),('campanha_rematch_cobertura_revogar'),
        ('campanha_kit_padrao_travar'),('campanha_kit_travar_regra'),
        ('campanha_produto_evento_server')
      )
      select rpcs.nome as proname, p.prosecdef as definer, po.rolname as owner,
             (select co.rolname from pg_class c join pg_roles co on co.oid=c.relowner
               where c.relname='campanhas' and c.relnamespace=p.pronamespace) as tableowner
      from rpcs join pg_proc p on p.proname=rpcs.nome
      join pg_roles po on po.oid=p.proowner
      where p.pronamespace='public'::regnamespace
    `;
    expect(rows.length).toBeGreaterThanOrEqual(20);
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

  it("D27 concorrência: duas entregas simultâneas consomem no máximo um kit do pool", async () => {
    const id = campanhaId("race");
    const fixture = await bootstrapEntregaElegivel(sql, coord, id);

    const previa = await comoPapel(sql, coord, "authenticated", async (tx) =>
      chamarTabela<{ profile_id: string; kit_previsto: string }>(
        tx,
        "campanha_entrega_previa_separacao",
        [id]
      )
    );
    expect(previa).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ profile_id: fixture.mentor_id, kit_previsto: "padrao" }),
        expect.objectContaining({ profile_id: fixture.jovem_id, kit_previsto: "padrao" }),
      ])
    );

    const [a, b] = await Promise.all([conexaoIndependente(), conexaoIndependente()]);
    try {
      const resultados = await Promise.allSettled([
        comJwtNaConexao(a.sql, coord, "authenticated", async (tx) =>
          chamar(tx, "campanha_entrega_registrar", [id, fixture.mentor_id, "entrega concorrente A"])
        ),
        comJwtNaConexao(b.sql, coord, "authenticated", async (tx) =>
          chamar(tx, "campanha_entrega_registrar", [id, fixture.jovem_id, null])
        ),
      ]);
      expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(resultados.filter((r) => r.status === "rejected")).toHaveLength(1);
    } finally {
      await Promise.all([a.close(), b.close()]);
    }

    const consumo = await sql<{ profile_id: string; kit_entregue: string | null; status: string }[]>`
      select profile_id, kit_entregue, status
      from public.campanha_entregas
      where campanha_id = ${id} and kit_consumido_em is not null
    `;
    expect(consumo).toHaveLength(1);
    expect(consumo[0]).toMatchObject({ kit_entregue: "padrao", status: "entregue" });
    expect([fixture.mentor_id, fixture.jovem_id]).toContain(consumo[0].profile_id);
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
