import {
  appEnvOk,
  buscarViaServiceRole,
  expect,
  atualizarViaServiceRole,
  inserirViaServiceRole,
  limparViaServiceRole,
  loginComSenha,
  test,
} from "../helpers";

// Home da especialista sem trilhas: o empty state depende da grade real.
// usa o esp2 da fixture — especialista sem duplas — e restaura a janela
// quinta 19–21 ao final de cada cenário. Screenshots são evidência visual da
// pendência/ativação em desktop e mobile.

const ESP_EMAIL = process.env.E2E_ESP_EMAIL ?? "esp-e2e@realiza.test";
const ESP2_EMAIL = process.env.E2E_ESP2_EMAIL ?? "esp2-e2e@realiza.test";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const ESP_PROFILE = "e2e00000-0000-4000-8000-000000000060";
const GRADE_ESP = "e2e00000-0000-4000-8000-0000000000f0";
const DUPLA_ESP = "e2e00000-0000-4000-8000-0000000000e0";
const ESP2_PROFILE = "e2e00000-0000-4000-8000-0000000000c0";
const GRADE_ESP2 = "e2e00000-0000-4000-8000-0000000000e1";
const SHOTS = "test-results/especialista-grade";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

async function continuarWizard(page: import("@playwright/test").Page) {
  const progress = page.getByRole("progressbar");
  const label = await progress.getAttribute("aria-label");
  const atual = Number(label?.match(/Passo (\d+)/)?.[1] ?? 0);
  await page.getByRole("button", { name: /^(Continuar|Começar)$/ }).click();
  await expect(progress).toHaveAttribute("aria-label", new RegExp(`Passo ${atual + 1} `), { timeout: 10_000 });
}

async function atePassoWizard(page: import("@playwright/test").Page, passo: number) {
  for (;;) {
    const label = await page.getByRole("progressbar").getAttribute("aria-label");
    if (Number(label?.match(/Passo (\d+)/)?.[1] ?? 0) >= passo) return;
    await continuarWizard(page);
  }
}


async function restaurarGradeEsp2() {
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP2_PROFILE}&id=not.eq.${GRADE_ESP2}`
  );
  const [fixture] = await buscarViaServiceRole<{ id: string }[]>(
    "especialista_grade",
    `select=id&id=eq.${GRADE_ESP2}`
  );
  if (!fixture) {
    await inserirViaServiceRole("especialista_grade", {
      id: GRADE_ESP2,
      profile_id: ESP2_PROFILE,
      dia_semana: 4,
      hora_inicio: "19:00",
      hora_fim: "21:00",
    });
  }
}

async function restaurarGradeEsp() {
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP_PROFILE}&id=not.eq.${GRADE_ESP}`
  );
  const [fixture] = await buscarViaServiceRole<{ id: string }[]>(
    "especialista_grade",
    `select=id&id=eq.${GRADE_ESP}`
  );
  if (!fixture) {
    await inserirViaServiceRole("especialista_grade", {
      id: GRADE_ESP,
      profile_id: ESP_PROFILE,
      dia_semana: 2,
      hora_inicio: "19:00",
      hora_fim: "21:00",
    });
  }
}

test.afterEach(async () => {
  await restaurarGradeEsp();
  await restaurarGradeEsp2();
});

test("home vazia sem grade: pendência honesta, CTA de configuração e mural antes dos chamados", async ({
  page,
}) => {
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP2_PROFILE}`
  );
  await loginComSenha(page, ESP2_EMAIL, SENHA);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  await expect(
    page.getByText("Você ainda não tem trilhas de mentoria especializada.")
  ).toBeVisible();
  await expect(
    page.getByText(/Os jovens só conseguem marcar sessões depois que você abrir/)
  ).toBeVisible();
  const cta = page.getByRole("link", { name: "Configurar horários" });
  await expect(cta).toHaveAttribute("href", "/perfil#horarios");

  const ordem = await page.evaluate(() => {
    // só o conteúdo: o menu lateral também diz "Meus chamados"
    const texto = document.querySelector("main")!.innerText;
    return {
      mural: texto.indexOf("Pedidos de especialista"),
      chamados: texto.indexOf("Meus chamados"),
    };
  });
  expect(ordem.mural).toBeGreaterThanOrEqual(0);
  expect(ordem.chamados).toBeGreaterThanOrEqual(0);
  expect(ordem.mural).toBeLessThan(ordem.chamados);
  await expect(page.locator("#mural-especialista")).toHaveJSProperty("open", true);
  await page.screenshot({
    path: `${SHOTS}/09-home-especialista-grade-vazia-desktop.png`,
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${SHOTS}/10-home-especialista-grade-vazia-mobile.png`,
    fullPage: true,
  });
});

test("home legada com trilha e sem grade: pendência acionável aparece fora do empty state", async ({
  page,
}) => {
  const [trilha] = await buscarViaServiceRole<{ id: string; status: string }[]>(
    "duplas",
    `select=id,status&id=eq.${DUPLA_ESP}`
  );
  expect(trilha?.status).toBe("ativa");
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP_PROFILE}`
  );
  await loginComSenha(page, ESP_EMAIL, SENHA);
  await page.goto("/");

  // a fixture tem trilha ativa: não é o empty state. A cobrança usa a copy
  // já existente e leva ao editor real da grade
  await expect(
    page.getByText("Você ainda não tem trilhas de mentoria especializada.")
  ).toHaveCount(0);
  await expect(
    page.getByText(/Os jovens só conseguem marcar sessões depois que você abrir/)
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Configurar horários" })).toHaveAttribute(
    "href",
    "/perfil#horarios"
  );
  await page.screenshot({
    path: `${SHOTS}/14-home-especialista-legada-com-trilha-sem-grade.png`,
    fullPage: true,
  });
});

test("home vazia com grade: estado ativo honesto e CTA pro mural", async ({
  page,
}) => {
  await restaurarGradeEsp2();
  await loginComSenha(page, ESP2_EMAIL, SENHA);
  await page.goto("/");

  await expect(
    page.getByText("Você ainda não tem trilhas de mentoria especializada.")
  ).toBeVisible();
  await expect(
    page.getByText(/Seus horários estão abertos\. Quando chegar um pedido/)
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver pedidos" })).toHaveAttribute(
    "href",
    "/#mural-especialista"
  );
  await page.screenshot({
    path: `${SHOTS}/11-home-especialista-grade-preenchida-desktop.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${SHOTS}/13-home-especialista-grade-preenchida-mobile.png`,
    fullPage: true,
  });
});


test("onboarding real: grade vazia falha fechado no servidor; grade existente conclui sem gravar matriz DPP", async ({ page }) => {
  await restaurarGradeEsp2();
  await atualizarViaServiceRole("profiles", `id=eq.${ESP2_PROFILE}`, { onboarded_em: null, consent_lgpd_em: new Date().toISOString() });
  try {
    await loginComSenha(page, ESP2_EMAIL, SENHA);
    await expect(page.getByRole("heading", { name: /Boas-vindas ao Realiza\.vc/ })).toBeVisible({ timeout: 15_000 });
    // mismatch proposital: a tela carregou com grade; o banco fica sem ela antes da conclusão
    await limparViaServiceRole("especialista_grade", `profile_id=eq.${ESP2_PROFILE}`);
    await continuarWizard(page);
    await continuarWizard(page);
    await atePassoWizard(page, 10);
    await expect(page.getByRole("heading", { name: "Quando você pode atender" })).toBeVisible();
    await continuarWizard(page);
    await page.getByRole("button", { name: "Assinar depois" }).click();
    await expect(page.getByRole("heading", { name: /Tudo certo/ })).toBeVisible();
    await page.getByRole("button", { name: "Começar" }).click();
    await expect(page.getByText("Antes de concluir, abra pelo menos um horário de atendimento.")).toBeVisible({ timeout: 10_000 });
    let [perfil] = await buscarViaServiceRole<{ onboarded_em: string | null }[]>("profiles", `select=onboarded_em&id=eq.${ESP2_PROFILE}`);
    expect(perfil?.onboarded_em).toBeNull();

    await restaurarGradeEsp2();
    await page.getByRole("button", { name: "Começar" }).click();
    await expect(page.getByRole("heading", { name: /Olá,/ })).toBeVisible({ timeout: 15_000 });
    [perfil] = await buscarViaServiceRole<{ onboarded_em: string | null }[]>("profiles", `select=onboarded_em&id=eq.${ESP2_PROFILE}`);
    expect(perfil?.onboarded_em).toBeTruthy();
    const [mp] = await buscarViaServiceRole<{ disponibilidade: unknown }[]>("mentor_profiles", `select=disponibilidade&profile_id=eq.${ESP2_PROFILE}`);
    expect(mp?.disponibilidade ?? null).toBeNull();
  } finally {
    await restaurarGradeEsp2();
    await atualizarViaServiceRole("profiles", `id=eq.${ESP2_PROFILE}`, { onboarded_em: new Date().toISOString(), consent_lgpd_em: null });
  }
});
