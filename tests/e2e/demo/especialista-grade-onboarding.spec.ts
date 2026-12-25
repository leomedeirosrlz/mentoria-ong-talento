import { expect, test } from "../helpers";

// Primeiro acesso da especialista na demo: a grade real entra no fluxo sem
// apagar o dataset maduro da persona — o overlay de sessão começa vazio em
// todo contexto novo do Playwright. Também cobre o híbrido, onde a matriz de
// pareamento DPP e os horários de atendimento especializado são passos
// separados. Screenshots ficam em test-results/especialista-grade/.

const SHOTS = "test-results/especialista-grade";

async function entrarNaDemoPendente(
  page: import("@playwright/test").Page,
  papel: "mentor_dpp" | "mentor_especialista"
) {
  await page.goto("/demo");
  await page.context().addCookies([
    { name: "demo_role", value: papel, url: page.url() },
  ]);
  await page.goto("/");
}

async function continuar(page: import("@playwright/test").Page) {
  const progress = page.getByRole("progressbar");
  const label = await progress.getAttribute("aria-label");
  const atual = Number(label?.match(/Passo (\d+)/)?.[1] ?? 0);
  await page.getByRole("button", { name: /^(Continuar|Começar)$/ }).click();
  await expect(progress).toHaveAttribute(
    "aria-label",
    new RegExp(`Passo ${atual + 1} `),
    { timeout: 10_000 }
  );
}

async function atePasso(page: import("@playwright/test").Page, passo: number) {
  const progress = page.getByRole("progressbar");
  for (;;) {
    const label = await progress.getAttribute("aria-label");
    const atual = Number(label?.match(/Passo (\d+)/)?.[1] ?? 0);
    if (atual >= passo) return;
    await continuar(page);
  }
}

test("especialista: passo de grade real, sem atalho, e conclusão depois de abrir horário", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrarNaDemoPendente(page, "mentor_especialista");
  await expect(
    page.getByRole("heading", { name: /Boas-vindas ao Realiza\.vc, Sofia/ })
  ).toBeVisible();

  // especialista pura: o passo 10 é a grade real — a matriz DPP não aparece
  await atePasso(page, 10);
  await expect(
    page.getByRole("heading", { name: "Quando você pode atender" })
  ).toBeVisible();
  await expect(
    page.getByText(/Os jovens só conseguem marcar sessões dentro destes horários/)
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Pular etapa" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Concluir agora" })).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Dias da semana" })
  ).toBeVisible();
  await expect(
    page.getByText("Nenhum horário ainda. Adicione o primeiro.")
  ).toBeVisible();
  await page.screenshot({
    path: `${SHOTS}/01-especialista-onboarding-grade-desktop.png`,
    fullPage: true,
  });

  await page.getByRole("button", { name: "Segunda" }).click();
  await page.getByRole("button", { name: /^Adicionar / }).click();
  await expect(page.getByText(/Segundas 18h–20h/)).toBeVisible({
    timeout: 10_000,
  });
  await page.screenshot({
    path: `${SHOTS}/02-especialista-grade-preenchida-desktop.png`,
    fullPage: true,
  });

  await continuar(page); // termo
  await expect(
    page.getByRole("heading", { name: "Termo de adesão ao trabalho voluntário", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Assinar depois" }).click();
  await expect(
    page.getByRole("heading", { name: /Tudo certo, Sofia/ })
  ).toBeVisible();
  await page.getByRole("button", { name: "Começar" }).click();

  await expect(page.getByRole("heading", { name: /Olá, Sofia/ })).toBeVisible({
    timeout: 15_000,
  });
  const ordem = await page.evaluate(() => {
    // só o conteúdo: a navegação também tem "Meus chamados"
    const texto = document.querySelector<HTMLElement>("#conteudo")!.innerText;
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
    path: `${SHOTS}/03-especialista-home-desktop.png`,
    fullPage: true,
  });
});

test("especialista mobile: sem grade a conclusão fica bloqueada e o servidor confirma o erro", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarNaDemoPendente(page, "mentor_especialista");
  await atePasso(page, 10);
  await expect(
    page.getByRole("heading", { name: "Quando você pode atender" })
  ).toBeVisible();
  await page.screenshot({
    path: `${SHOTS}/04-especialista-onboarding-grade-mobile.png`,
    fullPage: true,
  });

  await continuar(page); // termo
  await page.getByRole("button", { name: "Assinar depois" }).click();
  await expect(
    page.getByRole("heading", { name: /Tudo certo, Sofia/ })
  ).toBeVisible();
  const comecar = page.getByRole("button", { name: "Começar" });
  await expect(comecar).toBeDisabled();
  await expect(
    page.getByText("Antes de concluir, volte e abra pelo menos um horário de atendimento.")
  ).toBeVisible();
  await page.screenshot({
    path: `${SHOTS}/05-especialista-conclusao-bloqueada-mobile.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({
    path: `${SHOTS}/12-especialista-conclusao-bloqueada-desktop.png`,
    fullPage: true,
  });

  // o gate não é só visual: removendo o disabled por devtools, a action
  // responde o mesmo erro em vez de marcar o onboarding como concluído
  await comecar.evaluate((b) => { const botao = b as HTMLButtonElement; botao.disabled = false; botao.click(); });
  await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
  // segue no wizard: a conclusão não aconteceu nem com o disabled contornado
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Tudo certo, Sofia/ })
  ).toBeVisible();
});

test("híbrido: matriz de pareamento DPP e agenda de especialista são passos separados", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrarNaDemoPendente(page, "mentor_dpp");
  await expect(
    page.getByRole("heading", { name: /Boas-vindas ao Realiza\.vc, Ricardo/ })
  ).toBeVisible();

  // híbrido não vê o passo de recursos (038): passo 9 = matriz DPP,
  // passo 10 = grade real especializada
  await atePasso(page, 9);
  await expect(
    page.getByRole("heading", { name: "Quando você pode encontrar sua dupla" })
  ).toBeVisible();
  await expect(
    page.getByRole("grid", { name: "Dias e períodos livres na semana" })
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Dias da semana" })
  ).toHaveCount(0);
  await page.screenshot({
    path: `${SHOTS}/06-hibrido-matriz-dpp-desktop.png`,
    fullPage: true,
  });

  await continuar(page);
  await expect(
    page.getByRole("heading", { name: "Quando você pode atender" })
  ).toBeVisible();
  await expect(
    page.getByText(/Aqui é só para as sessões de especialista/)
  ).toBeVisible();
  await expect(
    page.getByRole("grid", { name: "Dias e períodos livres na semana" })
  ).toHaveCount(0);
  // a transição entre passos esmaece o conteúdo por alguns frames — espera
  // assentar pra screenshot não registrar um passo válido como "cinza demais"
  await page.waitForTimeout(600);
  await page.screenshot({
    path: `${SHOTS}/07-hibrido-grade-especialista-desktop.png`,
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${SHOTS}/08-hibrido-grade-especialista-mobile.png`,
    fullPage: true,
  });
});
