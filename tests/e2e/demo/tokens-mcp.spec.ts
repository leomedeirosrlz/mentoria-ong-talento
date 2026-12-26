// Demo (REALIZA-295): o passo a passo de conexão aparece pra quem visita,
// mas nenhum token pode ser gerado: não há sessão real por trás. O jovem não
// tem a seção em lugar nenhum (REALIZA-429).

import { entrarNaDemo, expect, test } from "../helpers";

const TITULO = "Realiza no ChatGPT e no Claude";

test("perfil de staff em demo ensina a conectar e não gera token", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/perfil");
  await expect(page.getByRole("heading", { name: TITULO })).toBeVisible();
  // o passo a passo mora recolhido no grupo
  await page.getByRole("heading", { name: TITULO }).click();
  await page.getByRole("button", { name: /Conecte com um token/ }).click();
  await expect(
    page.getByText("Na demonstração não dá pra gerar token.")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Gerar token" })).toHaveCount(0);
});

test("perfil do jovem em demo não mostra a seção de conexão", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentorado");
  await page.goto("/jovem/perfil");
  await expect(page.getByRole("heading", { name: "Conta e privacidade" })).toBeVisible();
  await expect(page.getByRole("heading", { name: TITULO })).toHaveCount(0);
});
