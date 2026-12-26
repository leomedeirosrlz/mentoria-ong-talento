import { entrarNaDemo, expect, test } from "../helpers";

// REALIZA-24 — horários livres no calendário do mentor. Ricardo e a Bia têm
// {ter,qui + noite}: a chave nasce desligada e, ligada, o dia diz quem pode.

test("mentor demo: chave desligada de fábrica; ligada, marca e frase no dia", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/agenda?aba=calendario");

  const chave = page.getByRole("checkbox", { name: "Mostrar horários livres" });
  await expect(chave).not.toBeChecked();
  await expect(page.locator("[data-tinta]")).toHaveCount(0);
  await chave.check();
  await expect(page.locator('[data-tinta="ambos"]').first()).toBeAttached();

  const cel = page.getByRole("button", { name: /livres à noite$/ }).first();
  await cel.click();
  const painel = page.locator('section[aria-label="Detalhe do dia selecionado"]');
  await expect(painel.getByText(/^Você.*Bia.*livres à noite$/)).toBeVisible();
});

test("coordenação não tem horários livres", async ({ page }) => {
  await entrarNaDemo(page, "coordenacao");
  await page.goto("/agenda?aba=calendario");
  await expect(page.locator('div[role="grid"]')).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Mostrar horários livres" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /livre/ })).toHaveCount(0);
  await expect(page.locator("[data-tinta]")).toHaveCount(0);
});
