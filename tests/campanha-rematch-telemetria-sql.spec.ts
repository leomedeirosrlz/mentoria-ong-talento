// Prova permanente do R7/rematch pós-D0 (FR-035) e da telemetria C05 (FR-041)
// da campanha 031. O arquivo é `.spec` de propósito: a suíte unitária padrão
// não conecta no Postgres; a execução é opt-in com CAMPANHA_SQL_IT=1 contra o
// projeto efêmero realiza-e2e já migrado.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adquirirLockCampanhas,
  assertSchemaCampanha,
  bancoSql,
  campanhasAtivasIds,
  chamar,
  chamarTabela,
  comoPapel,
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
const SUPERFICIES = { equipe: true, jovem: true, estudio3d: true };

// Números do passivo da dupla origem congelados no D0; qualquer 1..24 serve
// porque a dupla é criada limpa pela fixture.
const NUMEROS = [17, 18];

type DuplaFixture = {
  dupla_id: string;
  mentor_id: string;
  jovem_id: string;
  mentorado_id: string;
  turma: string;
  cronograma_id: string;
};

type ParticipanteRow = {
  s0: number;
  kit_padrao_em: string | null;
  kit_completo_em: string | null;
  kit_completo_via: string | null;
  kit_completo_pendente_desde: string | null;
};

function dataIsoEmDias(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Janela que cobre o dia civil de hoje: campanha_resolver_envio exige
// campanha ativa com hoje (BRT) entre inicio e fim para registrar a
// regularização de origem.
function janelaContendoHoje(): { inicio: string; fim: string } {
  return { inicio: dataIsoEmDias(-10), fim: dataIsoEmDias(10) };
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

// Dupla DPP fresca com mentor + jovem próprios da execução; devolve também
// turma/cronograma/mentorado porque a sucessora herda os três.
async function criarDuplaDpp(sql: Sql, prefixo: string): Promise<DuplaFixture> {
  const mentor = await criarUsuarioFixture(sql, "mentor_dpp", `mentor-${prefixo}`);
  const jovem = await criarUsuarioFixture(sql, "mentorado", `jovem-${prefixo}`);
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
    values (${mentoradoId}, ${`Fixture mentorado ${prefixo} ${execucao}`}, null, ${jovem.profile_id}, '{}'::text[], false, 'ativo')
  `;
  await sql`
    insert into public.duplas (id, turma, trilha, cronograma_id, mentor_id, mentorado_id, status, iniciada_em)
    values (${duplaId}, ${cronograma.turma}, 'dpp', ${cronograma.id}, ${mentor.profile_id}, ${mentoradoId}, 'ativa', current_date)
  `;
  return {
    dupla_id: duplaId,
    mentor_id: mentor.profile_id,
    jovem_id: jovem.profile_id,
    mentorado_id: mentoradoId,
    turma: cronograma.turma,
    cronograma_id: cronograma.id,
  };
}

describeSql(`campanha 031 rematch/telemetria SQL em Postgres efêmero (${motivoSkip})`, () => {
  const sql = bancoSql();
  let coord: Ator;
  let lockCampanhas: Awaited<ReturnType<typeof adquirirLockCampanhas>>;
  let ativasAnteriores: string[] = [];

  beforeAll(async () => {
    // posse exclusiva da vaga de campanha ativa: atravessa workers e
    // processos porque o lock vive no Postgres do efêmero
    lockCampanhas = await adquirirLockCampanhas();
    await assertSchemaCampanha(sql);
    coord = await criarCoordenacao(sql);
    ativasAnteriores = await campanhasAtivasIds(sql);
  }, 60_000);

  afterAll(async () => {
    // isolamento por construção: sobras da própria execução saem da vaga e
    // campanhas estrangeiras que estavam ativas antes voltam ao estado anterior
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

  it("R7/FR-035 rematch pós-D0: overlay da sucessora e efeito de kit só do jovem, origem intacta, revogação desfaz", async () => {
    const id = campanhaId("rematch");
    const janela = janelaContendoHoje();

    const orig = await criarDuplaDpp(sql, "orig");
    const mentorSuc = await criarUsuarioFixture(sql, "mentor_dpp", "mentsuc");
    const mentorSucAtor: Ator = {
      profile_id: mentorSuc.profile_id,
      user_id: mentorSuc.user_id,
      role: "mentor_dpp",
    };

    // campanhas_uma_ativa_uk impede qualquer segunda campanha ativa: limpa
    // resíduos de execuções anteriores ANTES do bootstrap, e também porque o
    // resolver_envio pega uma campanha ativa na janela sem ORDER BY.
    const ativasResiduais = await sql<{ id: string }[]>`
      select c.id from public.campanhas c
      where c.ativa and c.id <> ${id}
    `;
    for (const c of ativasResiduais) {
      await comoPapel(sql, coord, "authenticated", async (tx) => {
        await chamar(tx, "campanha_desativar", [c.id, "desativa resíduo de fixture"]);
      });
    }

    // Bootstrap exclusivamente por RPCs auditadas; D0 congela mentor e jovem
    // da origem com o mesmo passivo (PK de estoque é por participante).
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_configurar", [
        id,
        janela.inicio,
        janela.fim,
        "031-v1",
        SUPERFICIES,
        "bootstrap rematch de teste",
      ]);
      await chamar(tx, "campanha_kits_estoque_definir", [id, 10, "estoque rematch de teste"]);
    });
    await comoPapel(sql, coord, "service_role", async (tx) => {
      await chamar(tx, "campanha_d0_congelar", [
        id,
        {
          participantes: [
            {
              profile_id: orig.mentor_id,
              trilha: "mentor_com_dupla",
              estoque: [{ dupla_id: orig.dupla_id, numeros: NUMEROS }],
            },
            {
              profile_id: orig.jovem_id,
              trilha: "jovem",
              estoque: [{ dupla_id: orig.dupla_id, numeros: NUMEROS }],
            },
          ],
        },
      ]);
    });
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_ativar", [id, "ativação da campanha de teste"]);
    });

    // Regularização viva da dupla origem dentro da janela ativa.
    const [reg] = await comoPapel(sql, coord, "authenticated", async (tx) =>
      chamar<{ resultado: string }>(tx, "campanha_anistia_registrar", [
        orig.dupla_id,
        NUMEROS.length,
        true,
        "regularização da dupla origem registrada no teste SQL",
        "combinado de recuperação dos encontros",
      ])
    );
    const anistiaId = reg?.resultado;
    if (!anistiaId) throw new Error("campanha_anistia_registrar não retornou o id");
    const [anistia] = await sql<{ numeros: number[]; campanha_id: string }[]>`
      select numeros, campanha_id from public.campanha_anistias where id = ${anistiaId}
    `;
    expect(anistia?.campanha_id).toBe(id);
    expect((anistia?.numeros ?? []).map(Number)).toEqual(NUMEROS);

    // Rematch real pela RPC de domínio: mentor sai, o mesmo jovem segue na
    // dupla sucessora (remanejada_de aponta para a origem).
    const [rm] = await comoPapel(sql, coord, "authenticated", async (tx) =>
      tx<{ nova: string }[]>`
        select public.rematch_dupla(
          ${orig.dupla_id}, 'mentor', ${mentorSuc.profile_id},
          ${"mentor saiu do programa — remanejamento de teste"}
        ) as nova`
    );
    const duplaSuc = rm?.nova;
    if (!duplaSuc) throw new Error("rematch_dupla não retornou a dupla sucessora");
    const [suc] = await sql<{ remanejada_de: string | null; mentorado_id: string; status: string }[]>`
      select remanejada_de, mentorado_id, status::text as status
      from public.duplas where id = ${duplaSuc}
    `;
    expect(suc).toMatchObject({
      remanejada_de: orig.dupla_id,
      mentorado_id: orig.mentorado_id,
      status: "ativa",
    });

    const participante = async (profile: string): Promise<ParticipanteRow> => {
      const [r] = await sql<ParticipanteRow[]>`
        select s0,
               kit_padrao_em::text as kit_padrao_em,
               kit_completo_em::text as kit_completo_em,
               kit_completo_via,
               kit_completo_pendente_desde::text as kit_completo_pendente_desde
          from public.campanha_participantes
         where campanha_id = ${id} and profile_id = ${profile}
      `;
      if (!r) throw new Error(`participante ${profile} ausente na campanha`);
      return r;
    };
    const contagem = async (
      tabela: "campanha_estoque" | "campanha_entregas" | "campanha_participantes"
    ): Promise<number> => {
      const [r] = await sql<{ n: number }[]>`
        select count(*)::int as n from ${sql(tabela)} where campanha_id = ${id}
      `;
      return r?.n ?? -1;
    };
    // Helper interno sem EXECUTE de cliente (D36): chamado como owner, mesmo
    // padrão de anistia_numeros_cobertos no spec de anistia.
    const kitNumeros = async (profile: string): Promise<number[]> => {
      const [r] = await sql<{ numeros: number[] | null }[]>`
        select public.campanha_rematch_numeros_kit(${id}, ${profile}, ${duplaSuc}) as numeros
      `;
      return (r?.numeros ?? []).map(Number);
    };
    const coberturaDe = (dupla: string) =>
      comoPapel(sql, coord, "authenticated", async (tx) =>
        chamarTabela<{ numeros: number[]; d0_em: string | null }>(
          tx,
          "anistia_cobertura",
          [dupla]
        )
      );

    // Baseline antes da aprovação: sucessora sem overlay; linhas congeladas
    // do D0 para comparação exata depois.
    const mentorAntes = await participante(orig.mentor_id);
    const jovemAntes = await participante(orig.jovem_id);
    const [estoqueAntes, entregasAntes, participantesAntes] = [
      await contagem("campanha_estoque"),
      await contagem("campanha_entregas"),
      await contagem("campanha_participantes"),
    ];
    const [cobAntes] = await coberturaDe(duplaSuc);
    expect((cobAntes?.numeros ?? []).map(Number)).toEqual([]);
    expect(await kitNumeros(orig.jovem_id)).toEqual([]);

    // Guards da RPC: só coordenação aprova, números precisam ser subconjunto
    // da origem viva e a alvo precisa ser sucessora por remanejada_de. Erro
    // esperado em transação própria (a falha aborta a transação inteira).
    await expect(
      comoPapel(sql, mentorSucAtor, "authenticated", async (tx) =>
        chamar(tx, "campanha_rematch_cobertura_aprovar", [
          anistiaId,
          duplaSuc,
          NUMEROS,
          "mentor tentando aprovar cobertura",
        ])
      )
    ).rejects.toThrow(/coordena/i);
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) =>
        chamar(tx, "campanha_rematch_cobertura_aprovar", [
          anistiaId,
          duplaSuc,
          [5],
          "número fora do conjunto da origem",
        ])
      )
    ).rejects.toThrow(/cobertos pela regularização/i);
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) =>
        chamar(tx, "campanha_rematch_cobertura_aprovar", [
          anistiaId,
          orig.dupla_id,
          NUMEROS,
          "alvo não é sucessora da origem",
        ])
      )
    ).rejects.toThrow(/sucessora/i);

    // Aprovação pós-D0 pela coordenação (assinatura real da RPC é
    // origem_anistia, dupla sucessora, números, motivo).
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_rematch_cobertura_aprovar", [
        anistiaId,
        duplaSuc,
        NUMEROS,
        "cobertura aprovada depois do D0 pela coordenação",
      ]);
    });

    const coberturas = await sql<{ id: string; numero: number; revogado_em: string | null }[]>`
      select id, numero::int as numero, revogado_em::text as revogado_em
        from public.campanha_rematch_coberturas
       where origem_anistia_id = ${anistiaId} and dupla_id = ${duplaSuc}
       order by numero
    `;
    expect(coberturas.map((c) => c.numero)).toEqual(NUMEROS);
    expect(coberturas.every((c) => c.revogado_em === null)).toBe(true);

    // Prova temporal do cenário: toda aprovação é posterior ao d0_em.
    const [posD0] = await sql<{ pos_d0: boolean }[]>`
      select bool_and(c.aprovado_em > ca.d0_em) as pos_d0
        from public.campanha_rematch_coberturas c
        cross join public.campanhas ca
       where c.origem_anistia_id = ${anistiaId} and ca.id = ${id}
    `;
    expect(posD0?.pos_d0).toBe(true);

    // (a) overlay operacional: anistia_cobertura da sucessora passa a incluir
    // os números aprovados (versão unitária e em lote); a origem mantém a sua.
    const [cobSuc] = await coberturaDe(duplaSuc);
    expect((cobSuc?.numeros ?? []).map(Number)).toEqual(NUMEROS);
    const lote = await comoPapel(sql, coord, "authenticated", async (tx) =>
      tx<{ dupla_id: string; numeros: number[] }[]>`
        select * from public.anistia_cobertura(array[${duplaSuc}]::uuid[])`
    );
    expect(lote).toHaveLength(1);
    expect((lote[0]?.numeros ?? []).map(Number)).toEqual(NUMEROS);
    const [cobOrig] = await coberturaDe(orig.dupla_id);
    expect((cobOrig?.numeros ?? []).map(Number)).toEqual(NUMEROS);

    // (b) efeito de kit: números só para o jovem participante da sucessora.
    // Mentor participante (trilha mentor_com_dupla) e mentor da sucessora
    // (nem participante) ficam com conjunto vazio.
    expect(await kitNumeros(orig.jovem_id)).toEqual(NUMEROS);
    expect(await kitNumeros(orig.mentor_id)).toEqual([]);
    expect(await kitNumeros(mentorSuc.profile_id)).toEqual([]);

    // (c) R7: mentor original sem kit alterado (linha inteira idêntica),
    // sem linhas novas de estoque/entrega/participação e sem efeito na
    // sucessora fora da âncora do jovem.
    expect(await participante(orig.mentor_id)).toEqual(mentorAntes);
    expect(await contagem("campanha_estoque")).toBe(estoqueAntes);
    expect(await contagem("campanha_entregas")).toBe(entregasAntes);
    expect(await contagem("campanha_participantes")).toBe(participantesAntes);
    const [estoqueSuc] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.campanha_estoque
      where campanha_id = ${id} and dupla_id = ${duplaSuc}
    `;
    expect(estoqueSuc?.n).toBe(0);
    const [entregaMentorSuc] = await sql<{ n: number }[]>`
      select count(*)::int as n from public.campanha_entregas
      where campanha_id = ${id} and profile_id = ${mentorSuc.profile_id}
    `;
    expect(entregaMentorSuc?.n).toBe(0);

    // O único efeito permitido pelo R7: kit_completo_pendente_desde do jovem
    // participante da sucessora avança para o carimbo da aprovação.
    const jovemDepois = await participante(orig.jovem_id);
    expect(jovemDepois).toMatchObject({
      s0: jovemAntes.s0,
      kit_padrao_em: jovemAntes.kit_padrao_em,
      kit_completo_em: jovemAntes.kit_completo_em,
      kit_completo_via: jovemAntes.kit_completo_via,
    });
    const [ancora] = await sql<{ ok: boolean }[]>`
      select (p.kit_completo_pendente_desde = x.aprovado_em) as ok
        from public.campanha_participantes p
        cross join (
          select max(c.aprovado_em) as aprovado_em
            from public.campanha_rematch_coberturas c
           where c.dupla_id = ${duplaSuc}
        ) x
       where p.campanha_id = ${id} and p.profile_id = ${orig.jovem_id}
    `;
    expect(ancora?.ok).toBe(true);

    // (d) revogação manual remove o efeito do overlay, um número por vez.
    const cobId = (n: number): string => {
      const cob = coberturas.find((c) => c.numero === n);
      if (!cob) throw new Error(`cobertura do número ${n} não encontrada`);
      return cob.id;
    };
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_rematch_cobertura_revogar", [
        cobId(NUMEROS[0]),
        "revogação parcial da cobertura de teste",
      ]);
    });
    expect(await kitNumeros(orig.jovem_id)).toEqual([NUMEROS[1]]);
    const [cobParcial] = await coberturaDe(duplaSuc);
    expect((cobParcial?.numeros ?? []).map(Number)).toEqual([NUMEROS[1]]);

    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_rematch_cobertura_revogar", [
        cobId(NUMEROS[1]),
        "revogação final da cobertura de teste",
      ]);
    });
    expect(await kitNumeros(orig.jovem_id)).toEqual([]);
    const [cobVazia] = await coberturaDe(duplaSuc);
    expect((cobVazia?.numeros ?? []).map(Number)).toEqual([]);

    // Idempotente: repetição não lança nem sobrescreve autor/motivo gravados.
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_rematch_cobertura_revogar", [
        cobId(NUMEROS[1]),
        "motivo que não pode ser gravado",
      ]);
    });
    const [rev] = await sql<{ revogado_motivo: string; revogado_por: string }[]>`
      select revogado_motivo, revogado_por
        from public.campanha_rematch_coberturas where id = ${cobId(NUMEROS[1])}
    `;
    expect(rev).toMatchObject({
      revogado_motivo: "revogação final da cobertura de teste",
      revogado_por: coord.profile_id,
    });

    // A regularização de origem segue viva e o mentor original, intacto.
    const [anistiaFim] = await sql<{ anulada_em: string | null }[]>`
      select anulada_em::text as anulada_em
        from public.campanha_anistias where id = ${anistiaId}
    `;
    expect(anistiaFim?.anulada_em).toBeNull();
    expect(await participante(orig.mentor_id)).toEqual(mentorAntes);


    // Higiene da fixture: campanhas_uma_ativa_uk é global — campanha ativa
    // deixada para trás derruba os outros specs SQL do mesmo efêmero.
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_desativar", [id, "encerramento da fixture de rematch"]);
    });
  }, 30_000);

  it("C05/FR-041 telemetria: registrar_produto_eventos descarta campanha_* de mentorado no SQL; papel adulto grava", async () => {
    const jovemTel = await criarUsuarioFixture(sql, "mentorado", "jovemtel");
    const adultoTel = await criarUsuarioFixture(sql, "mentor_dpp", "adultotel");
    const jovemAtor: Ator = {
      profile_id: jovemTel.profile_id,
      user_id: jovemTel.user_id,
      role: "mentorado",
    };
    const adultoAtor: Ator = {
      profile_id: adultoTel.profile_id,
      user_id: adultoTel.user_id,
      role: "mentor_dpp",
    };

    // p_eventos é jsonb: o array JS vai direto — o postgres-js serializa
    // como jsonb; JSON.stringify dupla-codificaria numa string jsonb e o
    // recordset esvaziaria (prova empírica da fixture).
    const registrar = (ator: Ator, eventos: Record<string, unknown>[]) =>
      comoPapel(sql, ator, "authenticated", async (tx) =>
        chamar<{ resultado: number }>(tx, "registrar_produto_eventos", [eventos])
      );
    const eventosDe = async (profile: string) =>
      sql<{ acao: string; papel: string }[]>`
        select acao, papel from public.produto_eventos
        where profile_id = ${profile} order by acao
      `;

    // Beacon do jovem com ações campanha_*: o SQL descarta uma a uma, sem
    // erro — o retorno conta somente inserções reais.
    const [descarte] = await registrar(jovemAtor, [
      { superficie: "jovem", acao: "campanha_pagina_aberta", meta: { campanha: "t031" } },
      { superficie: "jovem", acao: "campanha_3d_fallback", meta: { motivo: "webgl" } },
    ]);
    expect(descarte?.resultado).toBe(0);
    expect(await eventosDe(jovemTel.profile_id)).toEqual([]);

    // O filtro é por ação+papel, não por sessão: pageview do mesmo jovem
    // continua entrando pela whitelist normal.
    const [pageview] = await registrar(jovemAtor, [
      { superficie: "jovem", acao: "pageview", meta: {} },
    ]);
    expect(pageview?.resultado).toBe(1);

    // Controle: papel adulto com as mesmas ações campanha_* grava — a ação
    // é whitelistada; só o papel real 'mentorado' bloqueia.
    const [adulto] = await registrar(adultoAtor, [
      { superficie: "equipe", acao: "campanha_pagina_aberta", meta: {} },
      { superficie: "equipe", acao: "campanha_3d_fallback", meta: {} },
    ]);
    expect(adulto?.resultado).toBe(2);
    expect(await eventosDe(adultoTel.profile_id)).toEqual([
      { acao: "campanha_3d_fallback", papel: "mentor_dpp" },
      { acao: "campanha_pagina_aberta", papel: "mentor_dpp" },
    ]);

    // Caminho server-side da mesma regra (grant só service_role): retorna
    // false sem inserir para mentorado e valida papel real em profiles.role.
    const [srvJovem] = await comoPapel(sql, coord, "service_role", async (tx) =>
      chamar<{ resultado: boolean }>(tx, "campanha_produto_evento_server", [
        jovemTel.profile_id,
        "server",
        "campanha_entrega_registrada",
        {},
        new Date(),
      ])
    );
    expect(srvJovem?.resultado).toBe(false);
    const [srvAdulto] = await comoPapel(sql, coord, "service_role", async (tx) =>
      chamar<{ resultado: boolean }>(tx, "campanha_produto_evento_server", [
        adultoTel.profile_id,
        "server",
        "campanha_entrega_registrada",
        {},
        new Date(),
      ])
    );
    expect(srvAdulto?.resultado).toBe(true);

    // Estado final das tabelas: jovem só com o pageview; adulto com as três.
    expect(await eventosDe(jovemTel.profile_id)).toEqual([
      { acao: "pageview", papel: "mentorado" },
    ]);
    const eventosAdulto = await eventosDe(adultoTel.profile_id);
    expect(eventosAdulto).toHaveLength(3);
    expect(eventosAdulto).toEqual(
      expect.arrayContaining([
        { acao: "campanha_entrega_registrada", papel: "mentor_dpp" },
      ])
    );
  });
});
