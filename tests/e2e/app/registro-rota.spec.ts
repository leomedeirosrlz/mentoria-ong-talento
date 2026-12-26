import {
  agirComConfirma,
  appEnvOk,
  buscarViaServiceRole,
  convergirDuplaAtiva,
  expect,
  inserirViaServiceRole,
  limparEncontrosDaDupla,
  loginComSenha,
  preencherDiaHora,
  relogar,
  test,
} from "../helpers";

// Rota dedicada de registro (REALIZA-473) contra backend real: home → rota
// em UMA navegação, salvar com evidências e concluir na ficha, encadear no
// próximo encontro, deep link antigo (#registrar-) ainda salvando, guardas
// de papel/estado e o colapso dos blocos do mentor e do jovem.
//
// Fixtures do scripts/seed-e2e-staging.mjs. A dupla é a mesma dos demais
// specs app: cada teste limpa o que criou (encontros + filhos da 0071) e
// devolve a dupla ao estado ativo no afterEach e no beforeEach.
const EMAIL = process.env.E2E_MENTOR_EMAIL ?? "";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const COORD_SENHA = process.env.E2E_COORD_PASSWORD || SENHA;
const DUPLA_ID =
  process.env.E2E_DUPLA_ID ?? "e2e00000-0000-4000-8000-000000000030";

const IDS = {
  mentorProfile: "e2e00000-0000-4000-8000-000000000010",
  jovemProfile: "e2e00000-0000-4000-8000-0000000000b0",
} as const;

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

/** Encontro direto no banco na dupla fixture. `dias` negativo = passado. */
async function criarEncontro(
  numero: number,
  {
    status = "realizado",
    dias = -2,
    hora = "19:00",
  }: { status?: "realizado" | "agendado" | "remarcado"; dias?: number; hora?: string } = {}
) {
  const dia = new Date(Date.now() + dias * 86400e3);
  const [hh, mm] = hora.split(":").map(Number);
  dia.setHours(hh, mm, 0, 0);
  const enc = await inserirViaServiceRole("encontros", {
    dupla_id: DUPLA_ID,
    numero,
    data_hora: dia.toISOString(),
    ...(status === "realizado" ? { realizado_em: dia.toISOString() } : {}),
    status,
    created_by: IDS.mentorProfile,
  });
  return String(enc.id);
}

/** Registro gravado direto (service role) — pros testes que só leem a ficha. */
async function inserirRegistro(encontroId: string) {
  return inserirViaServiceRole("registros", {
    encontro_id: encontroId,
    avaliacao: "boa",
    tema: "E2E: tema do registro",
  });
}

/** Gate 1 → 2 isolado — o teste de cobertura marca o encontro coberto no
 *  passo 2, entre os dois gates. */
async function avancarParaEtapa2(
  form: import("@playwright/test").Locator
) {
  await agirComConfirma(
    () => form.getByRole("button", { name: "Avançar" }).click(),
    () => form.getByRole("heading", { name: /Passo 2 de 3/ }).isVisible()
  );
}

/** Etapa 1 → 2 → 3 do wizard, sem pressupor pré-hidratação. Uma atividade
 *  no passo 2 fecha o conteúdo mínimo da 472 — tema e instrumento seguem o
 *  roteiro desde a 036. */
async function avancarAteCombinados(
  page: import("@playwright/test").Page,
  form: import("@playwright/test").Locator
) {
  await avancarParaEtapa2(form);
  await form.getByText("Conversa de acompanhamento", { exact: true }).click();
  await agirComConfirma(
    () => form.getByRole("button", { name: "Avançar" }).click(),
    () => form.getByRole("heading", { name: /Passo 3 de 3/ }).isVisible()
  );
}

/** "Sim" + duração 1h30 — o passo 1 enxuto (review #9): "Aconteceu como
 *  planejado?" grava no mesmo `avaliacao` de sempre, e os compartilhados
 *  que o encadeamento herda no rascunho. */
async function preencherEtapa1(
  page: import("@playwright/test").Page,
  form: import("@playwright/test").Locator
) {
  // o radio é sr-only: clica no rótulo visível (funciona antes da hidratação)
  await form.getByText("Sim", { exact: true }).click();
  const opcao90 = page.getByRole("option", { name: "1h30" });
  await agirComConfirma(
    () => form.locator("#duracao-select").click(),
    () => opcao90.isVisible()
  );
  await opcao90.click();
}

test.describe("rota de registro do encontro (REALIZA-473)", () => {
  test.beforeEach(async ({ page }) => {
    if (DUPLA_ID) {
      await limparEncontrosDaDupla(DUPLA_ID);
      await convergirDuplaAtiva(DUPLA_ID);
    }
    await loginComSenha(page, EMAIL, SENHA);
  });

  test.afterEach(async () => {
    if (DUPLA_ID) {
      await limparEncontrosDaDupla(DUPLA_ID);
      await convergirDuplaAtiva(DUPLA_ID);
    }
  });

  test("home → rota em uma navegação, salva e conclui na ficha com o bloco aberto", async ({
    page,
  }) => {
    const enc = await criarEncontro(3);

    // AC-473.1: a home do mentor leva direto pra rota, sem aba e sem hash
    await page.goto("/");
    await page
      .getByRole("link", { name: "Registrar 3º encontro" })
      .first()
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}/registrar/${enc}`)
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Registrar o 3º encontro" })
    ).toBeVisible();
    // a tela da tarefa não é a ficha: nenhuma árvore de abas
    await expect(page.getByRole("tablist")).toHaveCount(0);
    // o form é a tarefa e vem primeiro; o contexto virou um <details>
    // fechado de uma linha abaixo dele (review #9) — e um encontro que
    // já passou não vende "Entrar na chamada"
    const form = page.getByTestId("registro-form");
    await expect(form).toBeVisible();
    const roteiro = page.locator("details", {
      has: page.locator("summary", { hasText: /Roteiro do 3º encontro/ }),
    });
    await expect(roteiro).toBeVisible();
    await expect(roteiro).not.toHaveAttribute("open", "");
    const [yForm, yRoteiro] = await Promise.all([
      form.boundingBox().then((b) => b!.y),
      roteiro.boundingBox().then((b) => b!.y),
    ]);
    expect(yForm).toBeLessThan(yRoteiro);
    await expect(
      page.getByRole("link", { name: /Entrar na chamada/ })
    ).toHaveCount(0);
    await preencherEtapa1(page, form);
    await avancarAteCombinados(page, form);
    await agirComConfirma(
      () => form.getByRole("button", { name: "Salvar registro" }).click(),
      () => page.getByText(/Registro salvo/).first().isVisible()
    );

    // a etapa de evidências fica no mesmo lugar (K1) e o Concluir volta pra
    // tela de onde a pessoa veio, sem refresh concorrente
    await page.getByRole("button", { name: "Concluir" }).click();
    await expect(page).toHaveURL((u) => u.pathname === "/");
    await page.goto(`/duplas/${DUPLA_ID}?aba=encontros#registrar-${enc}`);
    const card = page.locator(`#registrar-${enc}`);
    const gatilhoRegistro = card.getByRole("button", { name: /^Registro/ });
    await expect(gatilhoRegistro).toHaveAttribute("aria-expanded", "true");
    await expect(card.getByText("registro pendente")).toHaveCount(0);

    // AC-473.2: o servidor gravou o fato e o registro
    const [salvo] = await buscarViaServiceRole<{ status: string; duracao_min: number }[]>(
      "encontros",
      `select=status,duracao_min&id=eq.${enc}`
    );
    expect(salvo.status).toBe("realizado");
    expect(salvo.duracao_min).toBe(90);
    const registros = await buscarViaServiceRole<{ id: string }[]>(
      "registros",
      `select=id&encontro_id=eq.${enc}`
    );
    expect(registros).toHaveLength(1);
  });

  test("retroativo da ficha navega no submit para o passo 2 dedicado", async ({
    page,
  }) => {
    // cobre a regressão real: a action revalida a rota de origem na mesma
    // resposta; o redirect server-side é o que garante o pouso no registro
    await page.goto(`/duplas/${DUPLA_ID}?aba=encontros`);
    await page
      .getByRole("button", { name: /Registrar encontro já realizado/ })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", {
        name: "Registrar encontro já realizado",
      })
    ).toBeVisible();

    await dialog.locator("#retro-numero-select").click();
    await page.getByRole("option", { name: /^4º encontro/ }).click();
    await preencherDiaHora(dialog, "2026-09-29T19:00");
    await dialog.getByRole("button", { name: "Registrar encontro" }).click();

    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}/registrar/[0-9a-f-]{36}\\?`),
      { timeout: 15_000 }
    );
    expect(new URL(page.url()).searchParams.get("fluxo")).toBe("retroativo");
    await expect(
      page.getByText("Encontro registrado. Agora conte como foi.")
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Registrar o 4º encontro",
      })
    ).toBeVisible();
    await expect(page.getByTestId("registro-form")).toBeVisible();
    // no Next 16 a promise da action é rejeitada com NEXT_REDIRECT mesmo no
    // sucesso — o catch do dialog não pode transformar isso em erro de rede
    await expect(page.getByText("Sem conexão. Tente de novo.")).toHaveCount(0);

    const encontroId = page.url().match(/registrar\/([0-9a-f-]{36})/)?.[1];
    expect(encontroId).toBeTruthy();
    const [row] = await buscarViaServiceRole<
      { numero: number; status: string; origem: string | null }[]
    >("encontros", `select=numero,status,origem&id=eq.${encontroId}`);
    expect(row).toMatchObject({
      numero: 4,
      status: "realizado",
      origem: "externo",
    });

    // o modal não era uma entrada de histórico: o voltar legítimo do passo 2
    // devolve a ficha revalidada, sem reabrir o passo 1 nem sugerir falha
    await page.goBack();
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}\\?aba=encontros`),
      { timeout: 15_000 }
    );
    await expect(
      page.getByRole("dialog", {
        name: "Registrar encontro já realizado",
      })
    ).toHaveCount(0);
    await expect(page.getByText("Sem conexão. Tente de novo.")).toHaveCount(0);
  });

  test("'Registrar também o 4º' abre o próximo sem copiar dados de outro dia", async ({
    page,
  }) => {
    const e3 = await criarEncontro(3, { dias: -3 });
    const e4 = await criarEncontro(4, { dias: -1 });

    await page.goto(`/duplas/${DUPLA_ID}/registrar/${e3}`);
    const form = page.getByTestId("registro-form");
    await preencherEtapa1(page, form);
    await avancarAteCombinados(page, form);

    const proximoTambem = page.getByRole("button", {
      name: "Registrar também o 4º encontro",
      exact: true,
    });
    await agirComConfirma(
      () => form.getByRole("button", { name: "Salvar registro" }).click(),
      () => proximoTambem.isVisible()
    );
    await expect(proximoTambem).toBeVisible({ timeout: 15_000 });
    await proximoTambem.click();

    // em dias diferentes nada passa: a data e a nota do 3º ficariam no 4º
    // (no mesmo dia passam: plano-em-dia.spec.ts)
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}/registrar/${e4}`),
      { timeout: 15_000 }
    );
    const form4 = page.getByTestId("registro-form");
    await expect(form4).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole("heading", { level: 1, name: "Registrar o 4º encontro" })
    ).toBeVisible({ timeout: 15_000 });
    await expect(form4.getByText(/Rascunho de .* restaurado/)).toHaveCount(0);
    await expect(
      form4.locator('input[name="avaliacao"][value="boa"]')
    ).not.toBeChecked();
    await expect(form4.locator("#duracao-select")).not.toContainText("1h30");
  });

  test("a sessão cobriu o 7º também — UM registro na âncora, o coberto realizado na mesma sessão", async ({
    page,
  }) => {
    // dois realizados sem registro: o 7º é o candidato de cobertura do 6º
    const e6 = await criarEncontro(6, { dias: -4 });
    const e7 = await criarEncontro(7, { dias: -2 });

    await page.goto(`/duplas/${DUPLA_ID}/registrar/${e6}`);
    const form = page.getByTestId("registro-form");
    await preencherEtapa1(page, form);

    // AC-473 (007 US11): a cobertura que existia só na ficha vale na rota.
    // O checklist desceu pro passo 2 junto das atividades (review #9)
    await avancarParaEtapa2(form);
    await expect(form.getByText("7º encontro")).toBeVisible();
    await form.getByText("7º encontro").click();
    await form.getByText("Conversa de acompanhamento", { exact: true }).click();
    await agirComConfirma(
      () => form.getByRole("button", { name: "Avançar" }).click(),
      () => form.getByRole("heading", { name: /Passo 3 de 3/ }).isVisible()
    );
    await agirComConfirma(
      () => form.getByRole("button", { name: "Salvar registro" }).click(),
      () => page.getByText(/Também cobriu o 7º encontro/).isVisible()
    );
    await expect(
      page.getByText(/Também cobriu o 7º encontro/)
    ).toBeVisible({ timeout: 15_000 });

    // o pós-save não oferece encadear pro nº que a sessão já cobriu
    await expect(
      page.getByRole("button", { name: "Registrar também o 7º encontro", exact: true })
    ).toHaveCount(0);

    // Concluir volta pra ficha com o bloco do 6º aberto. 018: o registro
    // mora só na âncora — a linha do 7º lê a sessão (texto + disclosure
    // do registro herdado), nunca um "Registrar" de pendência fantasma
    await page.getByRole("button", { name: "Concluir" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}\\?aba=encontros#registrar-${e6}`)
    );
    const linha7 = page.locator(`#registrar-${e7}`);
    await expect(
      linha7.getByText(/registrado junto com o 6º encontro/)
    ).toBeVisible();
    await expect(
      linha7.getByRole("button", { name: /^Registro/ })
    ).toBeVisible();
    await expect(
      linha7.getByRole("link", { name: "Registrar" })
    ).toHaveCount(0);

    // os dois fatos existem — realizado NA mesma sessão — mas o registro
    // é um só, na âncora, com o 7º na cobertura (clone por nº, nunca)
    const encs = await buscarViaServiceRole<
      { id: string; status: string; sessao_id: string | null }[]
    >("encontros", `select=id,status,sessao_id&id=in.(${e6},${e7})`);
    expect(encs).toHaveLength(2);
    expect(encs.every((e) => e.status === "realizado")).toBe(true);
    expect(encs[0].sessao_id).toBeTruthy();
    expect(encs[0].sessao_id).toBe(encs[1].sessao_id);
    const regs = await buscarViaServiceRole<
      { encontro_id: string; cobertura: number[] | null }[]
    >(
      "registros",
      `select=encontro_id,cobertura&encontro_id=in.(${e6},${e7})`
    );
    expect(regs).toHaveLength(1);
    expect(regs[0].encontro_id).toBe(e6);
    expect(regs[0].cobertura).toEqual([7]);
  });

  test("deep link legado #registrar- continua abrindo e salvando na ficha", async ({
    page,
  }) => {
    const enc = await criarEncontro(2);

    // AC-473.5: o link antigo (WhatsApp/e-mail) não quebra no PR1
    await page.goto(`/duplas/${DUPLA_ID}#registrar-${enc}`);
    const linha = page.locator(`#registrar-${enc}`);
    const form = linha.getByTestId("registro-form");
    await expect(form).toBeVisible({ timeout: 15_000 });

    await preencherEtapa1(page, form);
    await avancarAteCombinados(page, form);
    await agirComConfirma(
      () => form.getByRole("button", { name: "Salvar registro" }).click(),
      () => page.getByText(/Registro salvo/).first().isVisible()
    );

    const registros = await buscarViaServiceRole<{ id: string }[]>(
      "registros",
      `select=id&encontro_id=eq.${enc}`
    );
    expect(registros).toHaveLength(1);
  });

  test("guardas: futuro tem saída, já registrado e coordenação caem na ficha", async ({
    page,
  }) => {
    const futuro = await criarEncontro(6, { status: "agendado", dias: 10 });

    // AC-473.7 — futuro: cartão com saída nomeada, sem form
    await page.goto(`/duplas/${DUPLA_ID}/registrar/${futuro}`);
    await expect(page.getByText(/Marcado para .+\./)).toBeVisible();
    await expect(page.getByText("O registro abre depois do horário.")).toBeVisible();
    await expect(page.getByTestId("registro-form")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Voltar para a dupla" })
    ).toBeVisible();

    // já registrado: editar mora na ficha, com o bloco aberto
    const jaRegistrado = await criarEncontro(4, { dias: -4 });
    await inserirRegistro(jaRegistrado);
    await page.goto(`/duplas/${DUPLA_ID}/registrar/${jaRegistrado}`);
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}\\?aba=encontros#registrar-${jaRegistrado}`)
    );
    await expect(
      page
        .locator(`#registrar-${jaRegistrado}`)
        .getByRole("button", { name: /^Registro/ })
    ).toHaveAttribute("aria-expanded", "true");

    // id que não pertence à dupla cai no mesmo 404 (não vaza existência)
    await page.goto(
      `/duplas/${DUPLA_ID}/registrar/00000000-0000-4000-8000-000000000000`
    );
    await expect(page.getByText("Página não encontrada")).toBeVisible();

    // coordenação lê, não registra — volta pra ficha com o bloco aberto
    const doMentor = await criarEncontro(5, { dias: -2 });
    await relogar(page, COORD_EMAIL, COORD_SENHA);
    await page.goto(`/duplas/${DUPLA_ID}/registrar/${doMentor}`);
    await expect(page).toHaveURL(
      new RegExp(`/duplas/${DUPLA_ID}\\?aba=encontros#registrar-${doMentor}`)
    );
    await expect(
      page.getByRole("heading", { name: /Passo 1 de 3/ })
    ).toHaveCount(0);
  });

  test("colapso: os blocos do mentor e do jovem nascem fechados e o hash abre os dois", async ({
    page,
  }) => {
    const enc = await criarEncontro(3, { dias: -5 });
    await inserirRegistro(enc);
    await inserirViaServiceRole("avaliacoes_encontro", {
      dupla_id: DUPLA_ID,
      encontro_id: enc,
      estrelas: 5,
      respondido_por_profile_id: IDS.jovemProfile,
      // o mentor DPP só recebe a linha que o jovem liberou (RLS da 0071)
      avaliacao_visivel_mentor: true,
    });

    await page.goto(`/duplas/${DUPLA_ID}?aba=encontros`);
    const card = page.locator(`#registrar-${enc}`);
    const mentor = card.getByRole("button", { name: /^Registro/ });
    const jovem = card.getByRole("button", { name: /Avaliação do jovem/ });

    // AC-473.6: ambos fechados, com o resumo visível no trigger
    await expect(mentor).toHaveAttribute("aria-expanded", "false");
    await expect(jovem).toHaveAttribute("aria-expanded", "false");
    await expect(mentor).toContainText("E2E: tema do registro");
    await expect(jovem).toContainText(/pela conta do jovem/);

    // um clique abre os dois lados juntos (025/US6) — e o segundo fecha
    await mentor.click();
    await expect(mentor).toHaveAttribute("aria-expanded", "true");
    await expect(jovem).toHaveAttribute("aria-expanded", "true");
    await jovem.click();
    await expect(mentor).toHaveAttribute("aria-expanded", "false");
    await expect(jovem).toHaveAttribute("aria-expanded", "false");

    // o hash abre os dois: o link antigo revela o encontro inteiro
    await page.goto(`/duplas/${DUPLA_ID}?aba=encontros#registrar-${enc}`);
    await expect(mentor).toHaveAttribute("aria-expanded", "true");
    await expect(jovem).toHaveAttribute("aria-expanded", "true");
  });
});

test.describe("rota de registro no celular (390×844)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    if (DUPLA_ID) {
      await limparEncontrosDaDupla(DUPLA_ID);
      await convergirDuplaAtiva(DUPLA_ID);
    }
    await loginComSenha(page, EMAIL, SENHA);
  });

  test.afterEach(async () => {
    if (DUPLA_ID) {
      await limparEncontrosDaDupla(DUPLA_ID);
      await convergirDuplaAtiva(DUPLA_ID);
    }
  });

  test("sem scroll horizontal e o salvar alcançável em todas as etapas", async ({
    page,
  }) => {
    const enc = await criarEncontro(3);
    await page.goto(`/duplas/${DUPLA_ID}/registrar/${enc}`);

    const largura = () =>
      page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
      }));
    expect((await largura()).scroll).toBeLessThanOrEqual((await largura()).inner);

    const form = page.getByTestId("registro-form");
    await preencherEtapa1(page, form);
    await avancarAteCombinados(page, form);

    // AC-473.8: rodapé sticky com o primário à mão na última etapa
    const salvar = form.getByRole("button", { name: "Salvar registro" });
    await expect(salvar).toBeVisible();
    const fim = await largura();
    expect(fim.scroll).toBeLessThanOrEqual(fim.inner);
  });
});
