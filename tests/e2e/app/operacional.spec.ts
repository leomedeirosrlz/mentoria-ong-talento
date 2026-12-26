import {
  agirComConfirma,
  appEnvOk,
  atualizarViaServiceRole,
  buscarViaServiceRole,
  expect,
  inserirViaServiceRole,
  jwtDoUsuario,
  limparDuplas,
  limparEncontrosDaDupla,
  limparViaServiceRole,
  loginComSenha,
  restComoUsuario,
  test,
} from "../helpers";

// Fluxos operacionais da coordenação (REALIZA-99…103) contra backend real:
// fila "Aguardando par" em /pessoas, remanejamento atômico na ficha da dupla,
// pareamento em lote por CSV e o builder de cronograma de /turmas.
//
// Fixtures do scripts/seed-e2e-staging.mjs (ids e2e00000-*). Cada spec
// devolve o staging ao estado em que encontrou: a restauração roda no
// afterEach E no beforeEach — o piso que cobre um run morto no meio (o seed
// repete a mesma limpeza).
const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const COORD_SENHA = process.env.E2E_COORD_PASSWORD ?? "";
const DUPLA2_ID =
  process.env.E2E_DUPLA2_ID ?? "e2e00000-0000-4000-8000-000000000070";
// capacidade que o spec de risco pode subir — restaurada via coordenação
// (o guard de mentor_profiles bloqueia PATCH da service role)
let capacidadeMentorTocada: string | null = null;

const IDS = {
  mentor: "e2e00000-0000-4000-8000-000000000010",
  mentorado: "e2e00000-0000-4000-8000-000000000020",
  coord: "e2e00000-0000-4000-8000-000000000040",
  mentorReserva: "e2e00000-0000-4000-8000-000000000050",
  mentoradoDupla2: "e2e00000-0000-4000-8000-000000000060",
  mentoradoLivre: "e2e00000-0000-4000-8000-000000000080",
  mentorImport: "e2e00000-0000-4000-8000-000000000090",
  mentoradoImport: "e2e00000-0000-4000-8000-0000000000a0",
  // mentor com a dupla pausada do jovem-sem-DPP (REALIZA-113): o "cheio de
  // pausada" dos specs de capacidade — cap implícita 1, uso 1/1
  mentorColega: "e2e00000-0000-4000-8000-0000000000e2",
} as const;
const PROFILES_E2E = [
  IDS.mentor,
  IDS.coord,
  IDS.mentorReserva,
  IDS.mentorImport,
].join(",");
const MENTORADOS_E2E = [
  IDS.mentorado,
  IDS.mentoradoDupla2,
  IDS.mentoradoLivre,
  IDS.mentoradoImport,
].join(",");
// nome único do cronograma do spec — cleanup por prefixo, sem depender de id
const TURMA_E2E = "E2E Turma de teste";

test.skip(
  !appEnvOk() || !COORD_SENHA,
  "sem credenciais de teste (E2E_*) — pula specs de app"
);

/** Remove os cronogramas "E2E …" do staging. Eventos primeiro: a FK
 *  ciclo_eventos.cronograma_id (0061) NÃO tem ON DELETE CASCADE — apagar o
 *  cronograma direto batia em FK violation. */
async function limparCronogramasE2E() {
  const crons = await buscarViaServiceRole<{ id: string }[]>(
    "cronogramas",
    `select=id&turma=like.E2E%20*`
  );
  if (!crons.length) return;
  const ids = crons.map((c) => c.id).join(",");
  await limparViaServiceRole("ciclo_eventos", `cronograma_id=in.(${ids})`);
  await limparViaServiceRole("cronogramas", `id=in.(${ids})`);
}

/** DELETE de duplas por filtro — limparDuplas cobre TODOS os filhos
 *  NO ACTION de hoje (links do 0099, encerramentos, sols, chamados,
 *  linhagem remanejada_de), não só os de quando o helper nasceu. */
async function limparDuplasComLinks(filtro: string) {
  const rows = await buscarViaServiceRole<{ id: string }[]>(
    "duplas",
    `${filtro}&select=id`
  );
  await limparDuplas(rows.map((r) => r.id));
}

/** Devolve o staging ao estado do seed — idempotente, vale tanto pro
 *  afterEach quanto pro pre-clean de um staging que sobrou de run quebrado. */
async function restaurarFixtures() {
  // o card de risco pode subir a capacidade do primeiro mentor cheio; o
  // guard de mentor_profiles recusa service role, então restaura como coord
  if (capacidadeMentorTocada) {
    const nome = capacidadeMentorTocada;
    capacidadeMentorTocada = null;
    const [perfil] = await buscarViaServiceRole<{ id: string }[]>(
      "profiles",
      `select=id&nome=eq.${encodeURIComponent(nome)}`
    );
    if (perfil) {
      const jwt = await jwtDoUsuario(COORD_EMAIL, COORD_SENHA);
      await restComoUsuario(
        `mentor_profiles?profile_id=eq.${perfil.id}`,
        jwt,
        { method: "PATCH", body: { capacidade: 1 } }
      );
    }
  }
  // sucessora criada pelo remanejo (carrega remanejada_de=dupla2) e qualquer
  // vínculo do mentorado livre — depois a dupla2 volta a "ativa"
  await limparDuplasComLinks(`remanejada_de=eq.${DUPLA2_ID}`);
  await limparDuplasComLinks(`mentorado_id=eq.${IDS.mentoradoLivre}`);
  await atualizarViaServiceRole("duplas", `id=eq.${DUPLA2_ID}`, {
    status: "ativa",
    encerrada_em: null,
    motivo_encerramento: null,
    // 0217: o rematch DPP carimba desfecho* na ficha e a linha 'desfecho'
    // no ledger — a restauração apaga os dois pra devolver o seed "ativa"
    desfecho: null,
    desfecho_motivo: null,
    desfecho_obs: null,
    desfecho_em: null,
    desfecho_por: null,
  });
  await limparViaServiceRole("dupla_eventos", `dupla_id=eq.${DUPLA2_ID}`);
  // risco plantado pelo spec da sugestão de remanejo (encontro + registro
  // com precisa_apoio) — filhos da 0071 primeiro, igual ao seed
  await limparEncontrosDaDupla(DUPLA2_ID);
  // capacidade ajustada nos specs (updateCapacidadeMentor faz upsert): a
  // row que o spec cria sai — seed nunca semeia mentor_profiles pra esses
  // dois, então apagar a linha volta ao default implícito 1
  await limparViaServiceRole(
    "mentor_profiles",
    `profile_id=in.(${IDS.mentorReserva},${IDS.mentorColega})`
  );
  // par criado pelo import CSV (identificado pelo mentor fixture)
  await limparDuplasComLinks(`mentor_id=eq.${IDS.mentorImport}`);
  // afinidade plantada pelo spec de risco (afinidadeScore): o seed deixa
  // o par da dupla2 e o mentor import sem interesses/cidade/grade — o
  // teste de risco converge os três e esta restauração devolve o nulo
  // interesses é text[] NOT NULL nas duas tabelas — o "nulo" do seed é []
  await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentoradoDupla2}`, {
    disponibilidade: null,
    interesses: [],
    cidade: null,
  });
  await atualizarViaServiceRole("profiles", `id=eq.${IDS.mentorImport}`, {
    interesses: [],
    cidade: null,
  });
  // grade do import: o spec do remanejo cria a row quando o seed não tem
  // (inserirViaServiceRole ali) — apagar a linha devolve a ausência do seed;
  // só zerar a disponibilidade deixava a row criada para trás. DELETE é
  // idempotente: sem row, nada acontece.
  await limparViaServiceRole(
    "mentor_profiles",
    `profile_id=eq.${IDS.mentorImport}`
  );
  // rastros que os fluxos deixam: nota de saída do remanejo nas fichas das
  // fixtures e notificações "dupla_formada" (remanejo + import)
  await limparViaServiceRole(
    "pessoa_notas",
    `texto=like.*remanejamento*&or=(profile_id.in.(${PROFILES_E2E}),mentorado_id.in.(${MENTORADOS_E2E}))`
  );
  await limparViaServiceRole(
    "notificacoes",
    `profile_id=in.(${PROFILES_E2E})`
  );
  await limparCronogramasE2E();
}

/** 1ª terça estritamente futura — "YYYY-MM-DD" pro input date. */
function proximaTerca(): string {
  const d = new Date();
  const delta = (((2 - d.getDay()) % 7) + 7) % 7 || 7;
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test.describe("coordenação — fluxos operacionais", () => {
  test.beforeEach(async ({ page }) => {
    // restaura ANTES do login: um run quebrado no meio deixava a dupla2
    // encerrada/o mentorado livre pareado e o próximo spec nascia falho
    await restaurarFixtures();
    await loginComSenha(page, COORD_EMAIL, COORD_SENHA);
  });

  test.afterEach(async () => {
    await restaurarFixtures();
  });

  test("pessoas: fila 'Aguardando par' abre aberta com a contagem separada e lista o mentorado sem par", async ({
    page,
  }) => {
    await page.goto("/pessoas");
    // seção coord-only — aria-labelledby fixo do componente
    const fila = page.locator(
      'section[aria-labelledby="fila-espera-titulo"]'
    );
    // REALIZA-446: com gente esperando o card já abre — a fila é a
    // chamada de entrada, e o título separa os dois lados ("o que falta
    // pra parear" fica legível sem expandir nada)
    const gatilho = fila.getByRole("button", { name: /Aguardando par/ });
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    await expect(
      fila.getByText(/\d+ mentorado(s)? · \d+ mentor(es)? com vaga/)
    ).toBeVisible();
    // a mentorada fixture nunca teve dupla — espera na coluna de mentorados
    await expect(
      fila.getByRole("link", { name: "Abrir perfil de Mentorada E2E Livre" })
    ).toBeVisible();
  });

  test("remanejar o mentorado encerra a dupla e abre a sucessora", async ({
    page,
  }) => {
    // a janela de navegação pós-submit ganhou folga (45s) pro preview frio
    // — combinada com restore+login+dialog isso passa dos 60s do projeto
    test.setTimeout(90_000);
    await page.goto(`/duplas/${DUPLA2_ID}`);
    // review 21/11 (#9): "Remanejar dupla" virou item do ⋯ em todo
    // viewport (a 343 punha em linha no desktop). Quando a dupla está em
    // risco a sugestão da 115 também cria botões "Remanejar" por
    // candidato — o exact separa. O gesto composto é seguro de repetir
    const maisMenu = page.getByRole("button", { name: "Mais ações da dupla" });
    const itemRemanejo = page.getByRole("menuitem", {
      name: "Remanejar dupla",
      exact: true,
    });
    const dialog = page.getByRole("dialog");
    await agirComConfirma(
      async () => {
        await maisMenu.click();
        await itemRemanejo.click();
      },
      () => dialog.isVisible()
    );

    // quem sai: o mentorado da dupla (o radio mora dentro do label clicável)
    await dialog
      .locator("label", { hasText: "Trocar o mentorado" })
      .click();
    // opções chegam por fetch client-side — o trigger só existe pronto
    await dialog.locator("#remanejo-novo").click();
    await page
      .getByRole("option", { name: "Mentorada E2E Livre", exact: true })
      .click();
    await dialog
      .locator("#remanejo-detalhe")
      .fill("E2E: exercício de remanejamento");
    // a troca é irreversível — o resumo "antes → depois" aparece antes de
    // confirmar
    await expect(dialog.getByText(/será encerrada/)).toBeVisible();
    // clique pré-hidratação é no-op silencioso — repete até o botão entrar
    // em pending ("Remanejando…") ou a página já ter virado (o redirect da
    // action desmonta o dialog no sucesso). Rematch é idempotente do ponto de
    // vista do spec: se o 1º clique submeteu, o botão desabilita e um 2º
    // nem dispara; se errou, o alert embaixo explica em vez de estourar
    // cego no waitForURL.
    await agirComConfirma(
      () =>
        dialog.getByRole("button", { name: "Remanejar a dupla" }).click(),
      async () =>
        (await dialog
          .getByRole("button", { name: "Remanejando…" })
          .isVisible()
          .catch(() => false)) ||
        !(await dialog.isVisible().catch(() => false)) ||
        !page.url().includes(`/duplas/${DUPLA2_ID}`)
    );

    // a action empurra pra ficha da dupla nova (URL ≠ da antiga) com o
    // flash do remanejo (506) — o predicado lê a URL no instante da
    // navegação, antes do replaceState que limpa o parâmetro. Se a RPC
    // recusou, o alert inline do dialog é a resposta — a corrida falha com
    // a mensagem real em vez de um timeout de navegação que não diz nada.
    const alvo = page.waitForURL(
      (url) =>
        /^\/duplas\/[0-9a-f-]{36}$/.test(url.pathname) &&
        !url.pathname.includes(DUPLA2_ID) &&
        url.searchParams.get("remanejada") === "1",
      // action pesada (RPC + sinos + revalidate) + redirect em preview frio
      { timeout: 45_000 }
    );
    const recusa = dialog
      .getByRole("alert")
      .waitFor({ state: "visible", timeout: 45_000 })
      .then(async () => {
        throw new Error(
          `remanejo recusado pela action: ${(await dialog.getByRole("alert").textContent())?.trim()}`
        );
      });
    try {
      await Promise.race([alvo, recusa]);
    } finally {
      // o ramo perdedor segue pendente até o próprio timeout — sem o catch
      // ele vira unhandled rejection depois que o spec já seguiu em frente
      alvo.catch(() => {});
      recusa.catch(() => {});
    }
    // 506: a confirmação do remanejo é o banner da ficha sucessora — o
    // NEXT_REDIRECT corta o cliente do dialog antes de qualquer toast
    const flash = page.getByRole("status").filter({ hasText: "Dupla remanejada" });
    await expect(flash).toBeVisible({ timeout: 15_000 });
    await expect(
      flash.getByRole("link", { name: "Ver a ficha de origem" })
    ).toHaveAttribute("href", `/duplas/${DUPLA2_ID}`);
    // one-shot: o parâmetro sai da URL via replaceState e um refresh não
    // repete o aviso
    await expect(async () => {
      expect(page.url()).not.toContain("remanejada=");
    }).toPass({ timeout: 10_000 });
    await page.reload();
    await expect(page.getByText("Dupla remanejada")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: /Mentorada E2E Livre/ })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Originada de/)).toBeVisible({ timeout: 15_000 });

    // a ficha antiga guarda a linhagem: encerrada + aponta a sucessora
    await page.goto(`/duplas/${DUPLA2_ID}`);
    await expect(page.getByText(/Substituída por/)).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("link", { name: /Mentorada E2E Livre/ })
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText("Dupla encerrada", { exact: true })
    ).toBeVisible({ timeout: 15_000 });
    // remanejo é de dupla viva — a encerrada não oferece o gesto de novo:
    // nem botão solto, nem item no "Mais" (que sequer renderiza se nenhum
    // item couber no menu)
    const mais = page.getByRole("button", { name: "Mais ações da dupla" });
    if (await mais.isVisible().catch(() => false)) {
      await mais.click();
      await expect(
        page.getByRole("menuitem", { name: /Remanejar/ })
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
    }
    await expect(
      page.getByRole("button", { name: "Remanejar", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Remanejar dupla", exact: true })
    ).toHaveCount(0);
  });

  test("import CSV de pareamento resolve a prévia e cria a dupla", async ({
    page,
  }) => {
    // label exato da turma da fixture — a coluna turma resolve determinístico
    // mesmo com mais de um cronograma ativo no staging
    const [d2] = await buscarViaServiceRole<{ turma: string }[]>(
      "duplas",
      `select=turma&id=eq.${DUPLA2_ID}`
    );

    await page.goto("/duplas");
    await page.getByRole("button", { name: "Mais opções" }).click();
    await page.getByRole("menuitem", { name: "Importar CSV" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.locator("#importar-tipo-select").click();
    await page
      .getByRole("option", { name: "Duplas", exact: true })
      .click();
    await dialog
      .locator("#csv_text")
      .fill(
        `mentor;mentorado;turma\nMentor E2E Import;Mentorado E2E Import;${d2.turma}`
      );
    await dialog
      .getByRole("button", { name: "Pré-visualizar" })
      .click();

    // a prévia server-side resolveu os dois lados contra o diretório —
    // no preview a action pode passar dos 5s padrão (mesma tolerância das
    // asserts de staging abaixo)
    await expect(dialog.getByText(/1 dupla pronta/)).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      dialog.getByText("Pronta", { exact: true })
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "Criar 1 dupla" })
      .click();

    // a action cria dupla + sinos de uma vez — em suite serial de staging
    // pode passar dos 5s padrão sem estar quebrada
    await expect(dialog.getByText(/1 dupla criada/)).toBeVisible({
      timeout: 20_000,
    });
    // "Fechar" do footer — o X do header também se chama "Fechar"
    // (data-slot="dialog-close"), então filtro pelo botão de ação
    await dialog
      .locator('button[data-slot="button"]', { hasText: "Fechar" })
      .click();
    // a dupla nova aparece na lista (router.refresh da action). Na v5 o
    // lockup de nomes não é link — a linha densa tem "Ver ficha ›" — e a
    // massa saudável colapsa num <details>: a busca a traz pra linha cheia
    await page.getByLabel("Buscar dupla").fill("Mentor E2E Import");
    const listaDuplas = page.locator('section[aria-label="Lista de duplas"]');
    await expect(
      listaDuplas.getByText("Mentor E2E Import")
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      listaDuplas.getByRole("link", { name: "Ver ficha" })
    ).toBeVisible();
  });

  test("turmas: builder gera a prévia e grava o cronograma", async ({
    page,
  }) => {
    await page.goto("/turmas");
    await page.getByRole("link", { name: "Novo cronograma" }).click();
    await page.waitForURL("**/turmas/novo");

    // 4 encontros às terças; a exceção default (folga 8→9) não cabe num ciclo
    // de 4 — remover é parte do fluxo
    await page.locator("#cb-turma").fill(TURMA_E2E);
    await page.locator("#cb-total").fill("4");
    await page
      .getByRole("button", { name: "Remover exceção 1" })
      .click();
    await page.locator("#cb-primeiro").fill(proximaTerca());
    await page
      .getByRole("button", { name: "Gerar prévia do calendário" })
      .click();

    // prévia materializada: 4 encontros + preparação (7) + encerramento (1)
    await expect(
      page.getByText(/4 encontros oficiais · 12 eventos/)
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Criar cronograma" })
      .click();

    // a action leva direto ao detalhe da turma criada
    await page.waitForURL(/\/turmas\/[0-9a-f-]{36}/, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: new RegExp(TURMA_E2E) })
    ).toBeVisible();
    await expect(
      page.getByText(/4 encontros oficiais/).first()
    ).toBeVisible();
    // a sequência gravada: preparação, mentoria ativa (encontro 1 do guia) e
    // encerramento
    await expect(page.getByText("Mentoria ativa")).toBeVisible();
    await expect(
      page.getByText("Boas-vindas, histórias de vida e abertura")
    ).toBeVisible();
    await expect(
      page.getByText("Evento de encerramento do programa")
    ).toBeVisible();
  });

  // REALIZA-115 — dupla em risco vira pergunta de trabalho: o card sugere
  // quem assume cada lado (cheio marcado "sem vaga", não escondido) e o
  // clique abre o remanejo atômico de sempre já com o par escolhido
  test("dupla em risco sugere remanejo e abre o dialog pré-escolhido", async ({
    page,
  }) => {
    test.slow(); // dois writes em staging (risco plantado + ajuste de capacidade)
    // risco plantado: registro com avaliação baixa + dificuldade no último
    // encontro da dupla2 — o combo vira o motivo[0] do semáforo ("risco") e
    // o card nasce. O pedido de apoio segue junto mas no WP2 é eixo
    // separado — não compõe o motivo (cleanup tira os dois)
    const enc = await inserirViaServiceRole("encontros", {
      dupla_id: DUPLA2_ID,
      numero: 24, // encontros_numero_faixa = 1..24; o cleanup zera a dupla2
      status: "realizado",
      data_hora: new Date(Date.now() - 2 * 86400000).toISOString(),
      realizado_em: new Date(Date.now() - 2 * 86400000).toISOString(),
    });
    await inserirViaServiceRole("registros", {
      encontro_id: enc.id,
      avaliacao: "baixa",
      dificuldade: "participacao",
      precisa_apoio: true,
      // registroTemConteudo ignora row só com os enums; sem texto ele não
      // vira o "último registro" e o card lê o atraso no lugar do combo
      reflexoes: "Risco plantado pelo e2e: avaliação baixa e dificuldade.",
    });

    // Afinidade plantada: o par que fica (mentorada2) nasce no seed sem
    // interesses/cidade/grade — com os três nulos, afinidadeScore dá 0
    // pra todo mentor e o top-4 de livres do card vira ordem alfabética
    // do pool inteiro (demo + e2e), não afinidade: o import só aparecia
    // quando a composição do pool do run calhava. Convergir os três
    // sinais no par E no import dá a ele o topo por score de verdade
    // (agenda + temas únicos + cidade exclusiva da fixture);
    // restaurarFixtures devolve os nulos no cleanup.
    await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentoradoDupla2}`, {
      disponibilidade: { dias: ["ter", "qui"], periodos: ["noite"] },
      interesses: ["tema-e2e-remanejo-a", "tema-e2e-remanejo-b"],
      cidade: "Cidade E2E Remanejo",
    });
    await atualizarViaServiceRole("profiles", `id=eq.${IDS.mentorImport}`, {
      interesses: ["tema-e2e-remanejo-a", "tema-e2e-remanejo-b"],
      cidade: "Cidade E2E Remanejo",
    });
    const GRADE_IMPORT = { dias: ["ter", "qui"], periodos: ["noite"] };
    const [mpImport] = await buscarViaServiceRole<{ profile_id: string }[]>(
      "mentor_profiles",
      `select=profile_id&profile_id=eq.${IDS.mentorImport}`
    );
    if (mpImport) {
      await atualizarViaServiceRole(
        "mentor_profiles",
        `profile_id=eq.${IDS.mentorImport}`,
        { disponibilidade: GRADE_IMPORT }
      );
    } else {
      await inserirViaServiceRole("mentor_profiles", {
        profile_id: IDS.mentorImport,
        tipo: "dpp",
        disponibilidade: GRADE_IMPORT,
      });
    }

    await page.goto(`/duplas/${DUPLA2_ID}`);
    const card = page.locator(
      'section[aria-labelledby="remanejo-sugerido-titulo"]'
    );
    await expect(card).toBeVisible();
    // REALIZA-153: o card nasce recolhido — o gatilho carrega o motivo
    // como "scent" e a lista de candidatos só monta depois do clique
    const gatilho = card.getByRole("button", {
      name: /Sugerir remanejamento/,
    });
    await expect(gatilho).toHaveAttribute("aria-expanded", "false");
    await gatilho.click();
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    // WP2: o motivo do card é o 1º sinal do semáforo — o combo baixa +
    // dificuldade plantado. "Pedido de apoio" vive no eixo próprio, fora
    // dos sinais, então não abre a frase do remanejo (o gatilho repete o
    // motivo — a frase completa do painel desambigua)
    await expect(
      card.getByText(/Avaliação baixa e dificuldade de participação.*Se a conversa não destravar/)
    ).toBeVisible();

    // pool de mentores: o import (sem dupla) tem vaga e leva Remanejar.
    // O card corta a lista de cheios em 3; o "colega" da dupla pausada pode
    // ficar no "…e mais" conforme o ranking, então o fluxo de capacidade
    // usa o primeiro cheio visível (mesma régua 1/1 · sem vaga).
    const linhaImport = card.locator("li", { hasText: "Mentor E2E Import" });
    await expect(linhaImport).toBeVisible();
    const linhaCheia = card
      .locator("li")
      .filter({ hasText: /1\/1 · sem vaga/ })
      .first();
    await expect(linhaCheia).toBeVisible();
    const nomeCheio = (await linhaCheia.locator("p").first().innerText())
      .split(" 1/1")[0]
      .trim();
    await expect(
      linhaCheia.getByRole("button", { name: /aumentar capacidade/ })
    ).toBeVisible();

    // lado do mentorado: a fila "Aguardando par" ranqueada — a Mentorada
    // E2E Livre nunca teve dupla e segue no programa
    await expect(
      card.locator("li", { hasText: "Mentorada E2E Livre" })
    ).toBeVisible();

    // o clique abre o dialog de sempre com lado + par já escolhidos — o
    // resumo "antes → depois" prova a preseleção sem submeter nada
    await linhaImport
      .getByRole("button", { name: "Remanejar", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/será encerrada/)).toBeVisible({
      timeout: 15_000,
    });
    // o nome aparece no select já escolhido e no resumo — strict mode pede first
    await expect(dialog.getByText(/Mentor E2E Import/).first()).toBeVisible();
    // fecha pelo X (sr-only "Fechar") — sem submeter: a prova é a preseleção
    await dialog.getByRole("button", { name: "Fechar" }).click();
    await expect(dialog).not.toBeVisible();

    // a saída do cheio: o ajuste sobe a capacidade e o nome dele sai de
    // "sem vaga" pra candidato — o card re-renderiza pelo refresh
    capacidadeMentorTocada = nomeCheio;
    await linhaCheia
      .getByRole("button", { name: /aumentar capacidade/ })
      .click();
    // accessible name vem do título do dialog ("Capacidade de Mentor…")
    const capDialog = page.getByRole("dialog", { name: /Capacidade de/ });
    await expect(capDialog.getByText(/Cuida de 1 dupla em andamento/)).toBeVisible();
    await capDialog.locator("#cap-mentor").fill("2");
    await capDialog.getByRole("button", { name: "Salvar" }).click();
    // dev server compila a action no 1º hit — a janela de write em staging
    // pede folga maior que a dos cliques read-only
    await expect(capDialog).not.toBeVisible({ timeout: 30_000 });
    const linhaCheiaAgora = card.locator("li", {
      hasText: `${nomeCheio} 1/2`,
    });
    await expect(
      linhaCheiaAgora.getByRole("button", {
        name: "Remanejar",
        exact: true,
      })
    ).toBeVisible({ timeout: 30_000 });
    // o mentor saiu de 1/1 cheio pra 1/2 — outros seguem sem vaga
    await expect(linhaCheiaAgora.getByText(/sem vaga/)).not.toBeVisible();
    await expect(linhaCheiaAgora.getByText(/1\/2/)).toBeVisible();
  });

  // REALIZA-116 + rodada fev/2026 — o matching virou um estado do card
  // "Aguardando par" (modo Parear): as próprias colunas são o seletor,
  // mentor cheio fica clicável marcado "sem vaga" (a afinidade dele ainda
  // compara) e o "Formar dupla" abre o dialog já com os dois escolhidos.
  // Especialista não entra — pareja por demanda, não por reserva.
  test("parear: linhas clicáveis, só DPP e submit bloqueado até aumentar a capacidade", async ({
    page,
  }) => {
    test.slow(); // write de capacidade em staging no meio do fluxo
    await page.goto("/pessoas");

    const card = page.locator(
      'section[aria-labelledby="fila-espera-titulo"]'
    );
    await expect(
      card.getByText(/Aguardando par/)
    ).toBeVisible();
    // com espera na fila o card já abre — a guarda só cobre o caso
    // de fila vazia (total 0 = fechado por padrão)
    const gatilho = card.getByRole("button", {
      name: /Aguardando par/,
    });
    if ((await gatilho.getAttribute("aria-expanded")) === "false") {
      await gatilho.click();
    }

    // modo Parear: as duas colunas viram radiogroups — mentorado livre de
    // um lado, TODO mentor DPP ativo do outro (cheio afunda marcado)
    await card.getByRole("button", { name: "Parear", exact: true }).click();
    const colMentorados = card.getByRole("radiogroup", {
      name: "Mentorados livres",
    });
    const colMentores = card.getByRole("radiogroup", {
      name: "Mentores DPP",
    });
    await expect(colMentorados).toBeVisible();
    await expect(colMentores).toBeVisible();

    // X/Y por linha: reserva e colega (cap 1 com dupla viva) chegam cheios;
    // o import (sem dupla) mostra a vaga livre. Especialista não aparece:
    // "Esp E2E"/"Esp Dois E2E" ficam de fora do pool — demanda, não reserva
    const linhaReserva = colMentores.getByRole("radio", {
      name: /Mentor E2E Reserva/,
    });
    await expect(linhaReserva.getByText(/1\/1 · sem vaga/)).toBeVisible();
    await expect(
      colMentores.getByRole("radio", { name: /Mentor E2E Import/ }).getByText(/0\/1 · 1 vaga/)
    ).toBeVisible();
    await expect(
      colMentores
        .getByRole("radio", { name: /Mentor E2E Colega/ })
        .getByText(/1\/1 · sem vaga/)
    ).toBeVisible();
    // o híbrido entra uma única vez, pelo papel DPP
    await expect(
      colMentores.getByRole("radio", { name: /Mentor E2E Híbrido/ })
    ).toHaveCount(1);
    await expect(
      colMentores.getByRole("radio", { name: /Esp E2E|Esp Dois E2E/ })
    ).toHaveCount(0);

    // seleção por clique — o radio marca, o card de afinidade monta embaixo
    await colMentorados
      .getByRole("radio", { name: /Mentorada E2E Livre/ })
      .click();
    // a lista fixa de mentores NUNCA vira esqueleto quando o outro lado é
    // clicado — enquanto o rank recalcula só o bloco de sugestões mostra
    // a linha "buscando"; as linhas (e a seleção) ficam no lugar
    await expect(linhaReserva).toBeVisible();
    await expect(
      colMentores.getByRole("radio", { name: /Mentor E2E Import/ })
    ).toBeVisible();
    await linhaReserva.click();
    await expect(linhaReserva).toHaveAttribute("aria-checked", "true");
    // idem pro lado oposto: a mentorada escolhida continua marcada e
    // visível com o rank dos mentorados recalculando
    await expect(
      colMentorados.getByRole("radio", { name: /Mentorada E2E Livre/ })
    ).toHaveAttribute("aria-checked", "true");
    await expect(card.getByText("Afinidade do par")).toBeVisible();
    // mentor cheio selecionado: o aviso explica o caminho (aumentar a
    // capacidade) em vez de esconder a opção
    await expect(card.getByText(/está sem vaga/)).toBeVisible();

    // "Formar dupla" abre o dialog de sempre com os dois lados já
    // escolhidos — o select mostra o nome, não o placeholder
    await card
      .getByRole("button", { name: "Formar dupla", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("#mentor")).toContainText(
      "Mentor E2E Reserva",
      { timeout: 15_000 }
    );
    await expect(dialog.locator("#mentorado")).toContainText(
      "Mentorada E2E Livre"
    );

    // mentor lotado no dialog: submit bloqueado até a capacidade subir
    const submit = dialog.getByRole("button", { name: "Formar dupla" });
    await expect(submit).toBeDisabled();
    await expect(dialog.getByText(/está sem vaga/)).toBeVisible();
    await dialog
      .getByRole("button", { name: /aumentar capacidade/ })
      .click();
    // o dialog de capacidade abre aninhado ao NovaDuplaDialog — o nome
    // acessível ("Capacidade de …") é o escopo certo, não a ordem do DOM
    const capDialog = page.getByRole("dialog", { name: /Capacidade de/ });
    await capDialog.locator("#cap-mentor").fill("2");
    await capDialog.getByRole("button", { name: "Salvar" }).click();
    await expect(capDialog).not.toBeVisible({ timeout: 30_000 });
    // capacidade subiu pra 2 (uso 1) — o bloqueio cai na hora (onSaved
    // atualiza o mapa local sem depender do refresh)
    await expect(submit).toBeEnabled({ timeout: 30_000 });
    await expect(dialog.getByText(/está sem vaga/)).not.toBeVisible();
    // não forma a dupla — o spec só valida o destrave do submit
    await dialog.getByRole("button", { name: "Fechar" }).click();
  });
});
