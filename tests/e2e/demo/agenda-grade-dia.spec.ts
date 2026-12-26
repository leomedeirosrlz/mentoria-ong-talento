import type { Page } from "@playwright/test";
import { entrarNaDemo, expect, test } from "../helpers";

// REALIZA-163 — a visão "Dia" do calendário, navegando dia a dia.

const dia = (page: Page) =>
  page.locator("label", {
    has: page.locator('input[name="agenda-visao"][value="dia"]'),
  });

test.describe("REALIZA-163 — visão Dia do calendário (demo)", () => {
  test.use({ timezoneId: "America/Sao_Paulo" });

  test("mentor: data por extenso, navega de um dia e marca por ele", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/agenda?aba=calendario");
    await dia(page).click();

    await expect(page.getByRole("button", { name: "Dia anterior" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /, \d{1,2} de / })).toBeVisible();

    const rotulo = page.locator("#agenda-mes-rotulo");
    const antes = await rotulo.textContent();
    await page.getByRole("button", { name: "Próximo dia" }).click();
    await expect(rotulo).not.toHaveText(antes ?? "");
    await expect(
      page.getByRole("button", { name: /^(Marcar neste dia|Marcar um encontro)$/ })
    ).toBeVisible();
  });

  test("coordenação: vê o dia, sem marcar", async ({ page }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/agenda?aba=calendario");
    await dia(page).click();

    await expect(page.getByRole("heading", { name: /, \d{1,2} de / })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Marcar/ })).toHaveCount(0);
  });
});
