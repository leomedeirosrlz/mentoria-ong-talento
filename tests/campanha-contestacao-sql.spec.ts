// Prova permanente do fluxo de contestação da campanha 031 (FR-028/029/031/033):
// abertura pela coordenação dentro da janela, unicidade sem sobrescrita, papel
// negado, rejeição com âncora preservada, anulação com desfecho procedente
// atômico, idempotência da anulação e recusa de reenvio. `.spec` de propósito:
// execução opt-in com CAMPANHA_SQL_IT=1 contra o efêmero realiza-e2e migrado.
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
const SUPERFICIES = { equipe: true, jovem: true, estudio3d: true };
const NUMEROS = [9, 10];

type DuplaFixture = {
  dupla_id: string;
  mentor_id: string;
  jovem_id: string;
  mentorado_id: string;
  turma: string;
  cronograma_id: string;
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

describeSql(`campanha 031 contestação SQL em Postgres efêmero (${motivoSkip})`, () => {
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

  it("contestação abre na janela, não é sobrescrita, rejeição preserva âncora; anulação grava procedente atômico e remove overlay", async () => {
    const id = `t031-contest-${execucao}`;
    const janela = janelaContendoHoje();

    // duas duplas independentes: a primeira percorre o fluxo de rejeição, a
    // segunda o de anulação com contestação pendente — cada mentor é um
    // participante com regularização e contestação próprios
    const dupA = await criarDuplaDpp(sql, "dupa");
    const dupB = await criarDuplaDpp(sql, "dupb");
    const mentorAAtor: Ator = { profile_id: dupA.mentor_id, user_id: "", role: "mentor_dpp" };
    const [mentorAUser] = await sql<{ user_id: string }[]>`
      select user_id from public.profiles where id = ${dupA.mentor_id}
    `;
    mentorAAtor.user_id = mentorAUser?.user_id ?? "";

    // campanhas_uma_ativa_uk impede qualquer segunda campanha ativa: limpa
    // resíduos de outras execuções ANTES do bootstrap
    const ativasResiduais = await sql<{ id: string }[]>`
      select c.id from public.campanhas c where c.ativa and c.id <> ${id}
    `;
    for (const c of ativasResiduais) {
      await comoPapel(sql, coord, "authenticated", async (tx) => {
        await chamar(tx, "campanha_desativar", [c.id, "desativa resíduo de fixture"]);
      });
    }

    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_configurar", [
        id, janela.inicio, janela.fim, "031-v1", SUPERFICIES, "bootstrap contestação de teste",
      ]);
      await chamar(tx, "campanha_kits_estoque_definir", [id, 10, "estoque contestação de teste"]);
    });
    await comoPapel(sql, coord, "service_role", async (tx) => {
      await chamar(tx, "campanha_d0_congelar", [
        id,
        {
          participantes: [
            { profile_id: dupA.mentor_id, trilha: "mentor_com_dupla", estoque: [{ dupla_id: dupA.dupla_id, numeros: NUMEROS }] },
            { profile_id: dupA.jovem_id, trilha: "jovem", estoque: [{ dupla_id: dupA.dupla_id, numeros: NUMEROS }] },
            { profile_id: dupB.mentor_id, trilha: "mentor_com_dupla", estoque: [{ dupla_id: dupB.dupla_id, numeros: NUMEROS }] },
            { profile_id: dupB.jovem_id, trilha: "jovem", estoque: [{ dupla_id: dupB.dupla_id, numeros: NUMEROS }] },
          ],
        },
      ]);
    });
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_ativar", [id, "ativação da campanha de teste"]);
    });

    // regularização viva nas duas duplas: carimba a âncora
    // kit_completo_pendente_desde dos participantes (mentor e jovem)
    const registrar = async (dupla: string) => {
      const [reg] = await comoPapel(sql, coord, "authenticated", async (tx) =>
        chamar<{ resultado: string }>(tx, "campanha_anistia_registrar", [
          dupla, NUMEROS.length, true,
          "regularização registrada no teste de contestação",
          "combinado de recuperação dos encontros",
        ])
      );
      if (!reg?.resultado) throw new Error("registrar não devolveu o id da regularização");
      return reg.resultado as string;
    };
    const anistiaA = await registrar(dupA.dupla_id);
    const anistiaB = await registrar(dupB.dupla_id);

    const participante = async (profile: string) => {
      const [r] = await sql<{
        kit_completo_pendente_desde: string | null;
        kit_completo_contestado_em: string | null;
        kit_completo_contestado_por: string | null;
        kit_completo_contestado_motivo: string | null;
        kit_completo_contestacao_desfecho: string | null;
        kit_completo_contestacao_desfecho_em: string | null;
        kit_completo_contestacao_desfecho_por: string | null;
        kit_completo_contestacao_desfecho_motivo: string | null;
      }[]>`
        select kit_completo_pendente_desde::text, kit_completo_contestado_em::text,
               kit_completo_contestado_por, kit_completo_contestado_motivo,
               kit_completo_contestacao_desfecho,
               kit_completo_contestacao_desfecho_em::text,
               kit_completo_contestacao_desfecho_por,
               kit_completo_contestacao_desfecho_motivo
          from public.campanha_participantes
         where campanha_id = ${id} and profile_id = ${profile}
      `;
      if (!r) throw new Error(`participante ${profile} ausente`);
      return r;
    };
    const coberturaDe = (dupla: string) =>
      comoPapel(sql, coord, "authenticated", async (tx) =>
        chamarTabela<{ numeros: number[] }>(tx, "anistia_cobertura", [dupla])
      );

    // a âncora abriu para os dois mentores no registro
    expect((await participante(dupA.mentor_id)).kit_completo_pendente_desde).not.toBeNull();
    expect((await participante(dupB.mentor_id)).kit_completo_pendente_desde).not.toBeNull();
    expect((await participante(dupA.jovem_id)).kit_completo_pendente_desde).not.toBeNull();
    expect((await participante(dupB.jovem_id)).kit_completo_pendente_desde).not.toBeNull();

    // (3) papel negado: mentor comum não contesta — só coordenação
    await expect(
      comoPapel(sql, mentorAAtor, "authenticated", async (tx) =>
        chamar(tx, "campanha_kit_contestar", [id, dupA.mentor_id, "mentor tentando contestar"])
      )
    ).rejects.toThrow(/coordena/i);

    // (1) contestação abre dentro da janela, com demais requisitos pendentes
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_kit_contestar", [id, dupA.mentor_id, "resumo declarado diverge do cru"]);
      await chamar(tx, "campanha_kit_contestar", [id, dupB.mentor_id, "resumo declarado diverge do cru"]);
    });
    const contA1 = await participante(dupA.mentor_id);
    expect(contA1.kit_completo_contestado_em).not.toBeNull();
    expect(contA1.kit_completo_contestado_por).toBe(coord.profile_id);
    expect(contA1.kit_completo_contestado_motivo).toBe("resumo declarado diverge do cru");
    expect(contA1.kit_completo_contestacao_desfecho).toBeNull();

    // (2) repetição não sobrescreve: a implementação é no-op idempotente —
    // autor, motivo e carimbo da primeira permanecem intocados
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_kit_contestar", [id, dupA.mentor_id, "motivo que não pode ser gravado"]);
    });
    expect(await participante(dupA.mentor_id)).toEqual(contA1);

    // (4) rejeição: desfecho rejeitada com autor/motivo/timestamp, âncora
    // preservada exatamente e regularização intacta
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_kit_contestacao_rejeitar", [id, dupA.mentor_id, "cru confirma o resumo declarado"]);
    });
    const contA2 = await participante(dupA.mentor_id);
    expect(contA2.kit_completo_contestacao_desfecho).toBe("rejeitada");
    expect(contA2.kit_completo_contestacao_desfecho_por).toBe(coord.profile_id);
    expect(contA2.kit_completo_contestacao_desfecho_motivo).toBe("cru confirma o resumo declarado");
    expect(contA2.kit_completo_contestacao_desfecho_em).not.toBeNull();
    expect(contA2.kit_completo_pendente_desde).toBe(contA1.kit_completo_pendente_desde);
    const [anistA] = await sql<{ anulada_em: string | null }[]>`
      select anulada_em::text from public.campanha_anistias where id = ${anistiaA}
    `;
    expect(anistA?.anulada_em).toBeNull();

    // A2: o mesmo ciclo vale para o participante jovem — a regularização viva
    // da dupla sustenta a contestação dele e o carimbo é independente por pessoa
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_kit_contestar", [id, dupA.jovem_id, "resumo do jovem diverge do cru"]);
    });
    const contJovem = await participante(dupA.jovem_id);
    expect(contJovem.kit_completo_contestado_em).not.toBeNull();
    expect(contJovem.kit_completo_contestacao_desfecho).toBeNull();
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_kit_contestacao_rejeitar", [id, dupA.jovem_id, "cru confirma o resumo do jovem"]);
    });
    const contJovem2 = await participante(dupA.jovem_id);
    expect(contJovem2.kit_completo_contestacao_desfecho).toBe("rejeitada");
    expect(contJovem2.kit_completo_pendente_desde).toBe(contJovem.kit_completo_pendente_desde);
    expect(contJovem2.kit_completo_contestado_motivo).toBe("resumo do jovem diverge do cru");

    // overlay da dupla B inclui os números antes da anulação
    const [cobAntes] = await coberturaDe(dupB.dupla_id);
    expect((cobAntes?.numeros ?? []).map(Number)).toEqual(NUMEROS);

    // (5) anulação com contestação pendente: desfecho procedente atômico e
    // overlay sai do ar prospectivamente
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_anistia_anular", [id, anistiaB, "declaração comprovadamente incorreta"]);
    });
    const [anistB] = await sql<{ anulada_em: string | null; anulada_por: string | null; anulada_motivo: string | null }[]>`
      select anulada_em::text, anulada_por, anulada_motivo
        from public.campanha_anistias where id = ${anistiaB}
    `;
    expect(anistB?.anulada_em).not.toBeNull();
    expect(anistB?.anulada_por).toBe(coord.profile_id);
    expect(anistB?.anulada_motivo).toBe("declaração comprovadamente incorreta");
    const contB = await participante(dupB.mentor_id);
    expect(contB.kit_completo_contestacao_desfecho).toBe("procedente");
    expect(contB.kit_completo_contestacao_desfecho_por).toBe(coord.profile_id);
    expect(contB.kit_completo_contestacao_desfecho_motivo).toBe("declaração comprovadamente incorreta");
    const [cobDepois] = await coberturaDe(dupB.dupla_id);
    expect((cobDepois?.numeros ?? []).map(Number)).toEqual([]);

    // (6) anulação repetida é idempotente: nada é sobrescrito
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_anistia_anular", [id, anistiaB, "motivo que não pode ser gravado"]);
    });
    const [anistB2] = await sql<{ anulada_em: string | null; anulada_motivo: string | null }[]>`
      select anulada_em::text, anulada_motivo from public.campanha_anistias where id = ${anistiaB}
    `;
    expect(anistB2?.anulada_em).toBe(anistB?.anulada_em);
    expect(anistB2?.anulada_motivo).toBe("declaração comprovadamente incorreta");

    // (7) reenvio de regularização da mesma dupla falha: existe regularização
    // anulada e o fluxo comum recusa
    await expect(
      comoPapel(sql, coord, "authenticated", async (tx) =>
        chamar(tx, "campanha_anistia_registrar", [
          dupB.dupla_id, NUMEROS.length, true,
          "reenvio que não pode ser aceito",
          "combinado de recuperação dos encontros",
        ])
      )
    ).rejects.toThrow();

    // a contestação rejeitada do mentor A não vira procedente por tabela:
    // desfecho já decidido permanece
    expect((await participante(dupA.mentor_id)).kit_completo_contestacao_desfecho).toBe("rejeitada");

    // higiene da fixture: libera a vaga global de campanha ativa
    await comoPapel(sql, coord, "authenticated", async (tx) => {
      await chamar(tx, "campanha_desativar", [id, "encerramento da fixture de contestação"]);
    });
  }, 40_000);
});
