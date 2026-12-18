import {
  appEnvOk,
  buscarViaServiceRole,
  expect,
  loginComSenha,
  rpcViaServiceRole,
  test,
} from "../helpers";
import { baseEphemeraLocal } from "../campanha-ephemera";

// Smoke das rotas reais da campanha 031 ("Deixa em dia") contra backend
// real: /campanha (adulto/equipe), /campanha/coordenacao (painel),
// /jovem/campanha e o wizard /campanha/anistia/[duplaId]. Sem campanha
// configurada ou com a superfície desligada a rota responde 404 (kill
// switch, FR-024) — o spec aceita esse estado neutro e segue; o que não
// pode acontecer é 5xx.
//
// Pra as páginas renderizarem de verdade (não só o estado vazio) o
// beforeAll faz o bootstrap auditado na efêmera, na sequência exclusiva do
// runbook T059 — campanha_configurar → campanha_kits_estoque_definir →
// campanha_d0_congelar → campanha_ativar — toda via RPC com service role,
// que é o canal autorizado do campanha_assert_operacional. Nenhum
// INSERT/UPDATE direto em campanhas: as RPCs gravam os eventos próprios em
// campanha_config_eventos. Idempotente e não destrutivo: D0 já carimbado
// pula a congelação (um snapshot novo seria recusado pela RPC), a ativação
// é no-op em repetição e nada aqui apaga campanha, participantes, pontos
// ou estoque. Na efêmera LOCAL o bootstrap ainda toma a vaga única
// (campanhas_uma_ativa_uk) desativando via RPC qualquer ativa estrangeira
// herdada de runs anteriores — sem isso, run sem reset nunca ativava a
// fixture. Fora do localhost a estrangeira é real: nada é desativado e o
// retry de ativação segue o desenho original.
const MENTOR_EMAIL = process.env.E2E_MENTOR_EMAIL ?? "e2e-mentor@realiza.test";
const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const JOVEM_EMAIL = process.env.E2E_JOVEM_EMAIL ?? "jovem-e2e@realiza.test";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const COORD_SENHA = process.env.E2E_COORD_PASSWORD || SENHA;
const DUPLA_ID =
  process.env.E2E_DUPLA_ID ?? "e2e00000-0000-4000-8000-000000000030";
// id estável e namespaced — não colide com a edição real nem com campanhas
// de outros specs que possam rodar na mesma efêmera
const CAMPANHA_ID = "e2e-deixa-em-dia";

const TZ = "America/Sao_Paulo"; // fuso das janelas e das RPCs

/** Data civil de São Paulo (YYYY-MM-DD) com deslocamento em dias. */
function dataSp(deslocamentoDias = 0): string {
  return new Date(Date.now() + deslocamentoDias * 86400e3).toLocaleDateString(
    "en-CA",
    { timeZone: TZ }
  );
}

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

type CampanhaRow = {
  id: string;
  inicio: string;
  fim: string;
  ativa: boolean;
  d0_em: string | null;
};

async function lerCampanhaE2e(): Promise<CampanhaRow | null> {
  const [row] = await buscarViaServiceRole<CampanhaRow[]>(
    "campanhas",
    `select=id,inicio,fim,ativa,d0_em&id=eq.${CAMPANHA_ID}`
  );
  return row ?? null;
}

/** Snapshot do D0 derivado das linhas reais da efêmera — mesma forma que o
 *  job monta (montarSnapshotD0): o mentor da dupla fixture entra como
 *  mentor_com_dupla com o estoque dos passos oficiais já vencidos desde o
 *  início da dupla (a prévia do banco desconta realizados e coberturas na
 *  hora de expor os elegíveis) e o jovem da dupla entra na trilha jovem sem
 *  estoque — a regra 16/12 dele lê fatos, não snapshot. */
async function montarSnapshotCampanha(hoje: string) {
  const [dupla] = await buscarViaServiceRole<
    {
      id: string;
      mentor_id: string;
      mentorado_id: string;
      cronograma_id: string;
      iniciada_em: string | null;
    }[]
  >(
    "duplas",
    `select=id,mentor_id,mentorado_id,cronograma_id,iniciada_em&id=eq.${DUPLA_ID}`
  );
  const participantes: {
    profile_id: string;
    trilha: string;
    estoque: { dupla_id: string; numeros: number[] }[];
  }[] = [];
  if (dupla) {
    const eventos = await buscarViaServiceRole<
      { numero: number; data: string }[]
    >(
      "ciclo_eventos",
      `select=numero,data&cronograma_id=eq.${dupla.cronograma_id}&tipo=eq.encontro&numero=not.is.null&data=lte.${hoje}`
    );
    const numeros = [
      ...new Set(
        eventos
          .filter((e) => !dupla.iniciada_em || e.data >= dupla.iniciada_em)
          .map((e) => Number(e.numero))
      ),
    ].sort((a, b) => a - b);
    participantes.push({
      profile_id: dupla.mentor_id,
      trilha: "mentor_com_dupla",
      estoque: numeros.length ? [{ dupla_id: dupla.id, numeros }] : [],
    });
    const [mentorado] = await buscarViaServiceRole<
      { profile_id: string | null }[]
    >("mentorados", `select=profile_id&id=eq.${dupla.mentorado_id}`);
    if (mentorado?.profile_id) {
      participantes.push({
        profile_id: mentorado.profile_id,
        trilha: "jovem",
        estoque: [],
      });
    }
  }
  participantes.sort((a, b) => a.profile_id.localeCompare(b.profile_id));
  return { participantes };
}

/** Sequência exclusiva do runbook T059, só RPCs auditadas. Cada etapa é
 *  tolerante ao que já está carimbado — rodar duas vezes não muda nada. */
async function bootstrapCampanha() {
  const hoje = dataSp(0);
  const fim = dataSp(30);
  const antes = await lerCampanhaE2e();

  // 1) configurar — atualiza só antes do D0; depois do carimbo a RPC recusa
  //    e a configuração congelada vigora (é o caminho idempotente)
  try {
    await rpcViaServiceRole("campanha_configurar", {
      p_id: CAMPANHA_ID,
      p_inicio: hoje,
      p_fim: fim,
      p_regra_versao: "e2e-v1",
      p_superficies: { equipe: true, jovem: true, estudio3d: true },
      p_motivo: "Bootstrap e2e do smoke da campanha",
    });
  } catch (e) {
    if (!antes?.d0_em) throw e;
  }

  // 2) pool físico de kits — obrigatório antes do D0 carimbar
  try {
    await rpcViaServiceRole("campanha_kits_estoque_definir", {
      p_campanha: CAMPANHA_ID,
      p_quantidade: 40,
      p_motivo: "Bootstrap e2e do smoke",
    });
  } catch (e) {
    if (!antes) throw e; // sem campanha não havia o que definir — erro real
  }

  // 3) D0 — carimbo único: se já existe, pular (a RPC recusa snapshot
  //    diverso e o que está congelado é o estado válido)
  const depois = await lerCampanhaE2e();
  if (!depois?.d0_em) {
    await rpcViaServiceRole("campanha_d0_congelar", {
      p_campanha: CAMPANHA_ID,
      p_snapshot: await montarSnapshotCampanha(hoje),
    });
  }

  // 4) vaga única — na efêmera local, campanha ativa de runs anteriores
  //    (ex.: a `deixa-em-dia` que os specs SQL restauram ao fim) segura o
  //    índice campanhas_uma_ativa_uk para sempre; sem reset entre runs o
  //    bootstrap desistia após as tentativas. A fixture toma a vaga via
  //    RPC auditada (desativar = kill switch, não apaga nada). Fora do
  //    localhost (nightly contra staging) nada é desativado: lá quem
  //    segura a vaga é campanha real e o retry abaixo segue o desenho.
  const baseUrl = process.env.E2E_SUPABASE_URL ?? "";
  // Só o efêmero realiza-e2e (localhost:55321) libera desativar estrangeira:
  // o persistente local (54321) também é localhost e tem campanha real lá.
  const isLocal = baseEphemeraLocal(baseUrl);
  if (isLocal) {
    const estrangeiras = await buscarViaServiceRole<{ id: string }[]>(
      "campanhas",
      `select=id&ativa=eq.true&id=neq.${CAMPANHA_ID}`
    );
    for (const c of estrangeiras) {
      await rpcViaServiceRole("campanha_desativar", {
        p_campanha: c.id,
        p_motivo: "Bootstrap e2e do smoke: vaga única da fixture efêmera",
      });
    }
  }

  // 5) ativar — idempotente na repetição exata. Se outra campanha segurar a
  //    vaga única neste instante, re-tenta algumas vezes: os specs SQL da
  //    campanha passam pelo advisory lock e liberam a vaga em segundos.
  let ativou = false;
  for (let tentativa = 1; tentativa <= 20 && !ativou; tentativa += 1) {
    try {
      await rpcViaServiceRole("campanha_ativar", {
        p_campanha: CAMPANHA_ID,
        p_motivo: "Ativação e2e do smoke da campanha",
      });
      ativou = true;
    } catch (e) {
      const ativas = await buscarViaServiceRole<{ id: string }[]>(
        "campanhas",
        "select=id&ativa=eq.true&limit=1"
      );
      if (ativas.length === 0) throw e;
      await new Promise((r) => setTimeout(r, 750));
    }
  }

  // bootstrap sem campanha ativa no fim é falha de setup, não estado neutro:
  // melhor quebrar aqui do que produzir asserts vacuosos nas 4 rotas
  const final = await lerCampanhaE2e();
  if (!final?.ativa || !final.d0_em) {
    throw new Error(
      `bootstrap incompleto: campanha ${CAMPANHA_ID} ativa=${final?.ativa} d0=${final?.d0_em ?? "ausente"}`
    );
  }
}

test.describe("Campanha 031 — smoke das rotas reais", () => {
  test.beforeAll(bootstrapCampanha);

  test("mentor: GET /campanha — trilha e passos reais do participante", async ({
    page,
  }) => {
    await loginComSenha(page, MENTOR_EMAIL, SENHA);
    const res = await page.goto("/campanha");
    expect(res, "navegação sem resposta").not.toBeNull();
    // depois do bootstrap ativo, 404 é falha funcional (superfície desligada,
    // campanha inativa ou kill switch indevido), não estado aceitável
    expect(res!.status(), "GET /campanha não pode 404 nem 5xx").toBeLessThan(400);

    await expect(
      page.getByRole("heading", { level: 1, name: "Deixa em dia" })
    ).toBeVisible({ timeout: 15_000 });
    // o mentor da dupla fixture é participante com trilha e estoque: a página
    // precisa mostrar a trilha real — passos da dupla ou kits a desbloquear —
    // e nunca os estados neutros de inelegível/pausada
    await expect(
      page
        .getByRole("heading", { name: "Seus passos" })
        .or(page.getByRole("heading", { name: "Kits para desbloquear" }))
        .first()
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", {
        name: "Edição sem trilha de kits para este perfil",
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Campanha pausada nesta edição" })
    ).toHaveCount(0);
  });

  test("coordenação: GET /campanha/coordenacao — painel operacional real", async ({
    page,
  }) => {
    await loginComSenha(page, COORD_EMAIL, COORD_SENHA);
    const res = await page.goto("/campanha/coordenacao");
    expect(res, "navegação sem resposta").not.toBeNull();
    expect(
      res!.status(),
      "GET /campanha/coordenacao não pode ser erro 5xx"
    ).toBeLessThan(500);

    await expect(
      page.getByRole("heading", { level: 1, name: /Campanha/ })
    ).toBeVisible({ timeout: 15_000 });
    // com a campanha bootstrapada ativa o painel operacional renderiza as
    // seções reais — não basta o h1 genérico do estado vazio
    await expect(
      page.getByRole("heading", { name: "Participantes e entregas" })
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "Regularizações e contestações" })
    ).toBeVisible({ timeout: 15_000 });
  });

  test("jovem: GET /jovem/campanha — trilha e kits reais do participante", async ({
    page,
  }) => {
    await loginComSenha(page, JOVEM_EMAIL, SENHA);
    const res = await page.goto("/jovem/campanha");
    expect(res, "navegação sem resposta").not.toBeNull();
    expect(res!.status(), "GET /jovem/campanha não pode 404 nem 5xx").toBeLessThan(400);

    await expect(
      page.getByRole("heading", { level: 1, name: "Deixa em dia" })
    ).toBeVisible({ timeout: 15_000 });
    // o jovem da dupla fixture entra no D0 como participante da trilha jovem:
    // passos 16/12 ou vitrine de kits precisam renderizar — estados neutros
    // de indisponível/pausada são regressão funcional, não variação válida
    await expect(
      page
        .getByRole("heading", { name: "Seus passos" })
        .or(page.getByRole("heading", { name: "Kits da edição" }))
        .first()
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "Edição indisponível para sua conta" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Campanha pausada no momento" })
    ).toHaveCount(0);
  });

  test("mentor: GET /campanha/anistia/[dupla] — wizard com números elegíveis reais", async ({
    page,
  }) => {
    // a fixture tem estoque congelado na dupla: a prévia precisa oferecer
    // números elegíveis — sem eles o wizard 404 é falha de bootstrap/regra
    const elegiveis = await buscarViaServiceRole<{ numero: number }[]>(
      "campanha_estoque",
      `select=numero&campanha_id=eq.${CAMPANHA_ID}&dupla_id=eq.${DUPLA_ID}&limit=1`
    );
    expect(
      elegiveis.length,
      "estoque da dupla fixture na campanha e2e não pode estar vazio"
    ).toBeGreaterThan(0);

    await loginComSenha(page, MENTOR_EMAIL, SENHA);
    const res = await page.goto(`/campanha/anistia/${DUPLA_ID}`);
    expect(res, "navegação sem resposta").not.toBeNull();
    expect(res!.status(), "GET /campanha/anistia não pode 404 nem 5xx").toBeLessThan(400);

    await expect(
      page.locator('[data-campanha-wizard="regularizacao"]')
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", {
        name: "Passos pendentes",
      })
    ).toBeVisible({ timeout: 15_000 });
  });
});

