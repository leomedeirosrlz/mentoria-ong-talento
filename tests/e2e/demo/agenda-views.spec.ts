import type { Page } from "@playwright/test";
import { entrarNaDemo, expect, test } from "../helpers";

// Calendário na demo: Ricardo (mentor_dpp) tem {ter,qui}/{noite} e a Bia
// também. Tudo lê, nada escreve.
const DEMO_MSG = "Modo demonstração. Nada é gravado de verdade.";

const visao = (page: Page, v: string) =>
  page.locator("label", {
    has: page.locator(`input[name="agenda-visao"][value="${v}"]`),
  });

test.describe("agenda demo — visões do calendário", () => {
  test.use({ timezoneId: "America/Sao_Paulo" });

  test("mentor: semana tem as horas, e tocar no vazio abre o agendamento", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/agenda?aba=calendario");

    for (const v of ["dia", "mes", "semana"])
      await expect(
        page.locator(`input[name="agenda-visao"][value="${v}"]`)
      ).toBeAttached();
    await visao(page, "semana").click();

    const grade = page.locator("div[class*='grid-cols-[2.5rem']");
    await expect(grade.getByText("19h", { exact: true })).toBeVisible();

    // horários livres nascem desligados
    await expect(grade.locator("span[data-tinta]")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Mostrar horários livres" }).check();
    await expect(grade.locator('span[data-tinta="ambos"]')).toHaveCount(8);

    const qua = page.getByRole("button", { name: /^Agendar encontro: Quarta/ });
    const box = await qua.boundingBox();
    if (!box) throw new Error("coluna sem bounding box");
    await qua.click({ position: { x: box.width / 2, y: box.height * 0.25 } });
    await page.getByRole("menuitem", { name: /Remarcar com Bia/ }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: /º encontro/ })).toBeVisible();
    await expect(dialog.locator('input[type="date"]')).toBeVisible();
  });

  test("coordenação: sem agendar, e a cobertura do ciclo mora no ⋯", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/agenda?aba=calendario");

    await visao(page, "semana").click();
    await expect(
      page.getByRole("button", { name: /^Agendar encontro/ })
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Mais opções do calendário" }).click();
    await page.getByRole("menuitem", { name: "Cobertura do ciclo" }).click();
    await expect(
      page.getByRole("region", { name: /Timeline dos encontros do ciclo/ })
    ).toBeVisible();
  });

  test("?jw=ciclo abre na cobertura, com e sem ?aba=", async ({ page }) => {
    await entrarNaDemo(page, "coordenacao");
    const timeline = page.getByRole("region", {
      name: /Timeline dos encontros do ciclo/,
    });
    await page.goto("/agenda?jw=ciclo");
    await expect(timeline).toBeVisible();
    await page.goto("/agenda?aba=calendario&jw=ciclo");
    await expect(timeline).toBeVisible();
  });

  test("abre em hoje, e a demo não grava", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/agenda?aba=calendario");
    await expect(page.locator('button[aria-current="date"]')).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await page.getByRole("button", { name: "Marcar neste dia" }).click();
    await page.getByRole("button", { name: "Com Matheus" }).click();
    // quem já tem encontro marcado passa pela remarcação, que pede o motivo
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").last().click();
    await page.getByRole("option").first().click();
    const confirmar = dialog.getByRole("button", { name: /^Confirmar/ });
    await confirmar.click();
    // fora do horário marcado pelos dois o primeiro toque só avisa
    const mesmoAssim = dialog.getByRole("button", { name: /mesmo assim$/ });
    await expect(mesmoAssim.or(page.getByText(DEMO_MSG))).toBeVisible();
    if (await mesmoAssim.isVisible()) await mesmoAssim.click();
    await expect(page.getByText(DEMO_MSG)).toBeVisible();
  });
});
