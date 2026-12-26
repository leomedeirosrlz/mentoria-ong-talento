import { entrarNaDemo, expect, test } from "../helpers";

const DUPLA_T2C = "de000000-0000-4000-8000-000000001549";

test.describe("demo — atritos", () => {
  test("mentor: a frase das notas uma vez, sem 'Sem avaliação' por cartão", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto(`/duplas/${DUPLA_T2C}?aba=encontros`);
    await expect(
      page.getByText("As notas aparecem para você em média, a cada 3 avaliações.")
    ).toHaveCount(1);
    await expect(page.getByText(/Sem avaliação do jovem/)).toHaveCount(0);
  });

  test("coordenação: todo cartão da fila tem WhatsApp no ⋯", async ({ page }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/");
    const cartoes = page.locator('li[data-guia="equipe-dupla"]');
    await expect(cartoes.first()).toBeVisible();
    for (let i = 0; i < (await cartoes.count()); i++) {
      const cartao = cartoes.nth(i);
      if (!(await cartao.isVisible())) continue;
      await cartao.getByRole("button", { name: "Ações da dupla" }).click();
      await expect(
        page.getByRole("menuitem", { name: /^Chamar \S+ no WhatsApp$/ })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
    }
    await expect(page.getByText(/e contato/)).toHaveCount(0);
  });

  test("jovem no celular: Avaliar abre aqui, com Enviar já à vista", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/minha-dupla");
    await page.getByRole("button", { name: "Avaliar", exact: true }).click();
    const dialogo = page.getByRole("dialog");
    await expect(page).toHaveURL(/\/jovem\/minha-dupla/);
    await expect(dialogo.getByText("Contar mais (opcional)")).toBeVisible();
    await expect(dialogo.locator('[name="comentario"]')).toBeHidden();
    await expect(
      dialogo.getByRole("button", { name: "Enviar avaliação" })
    ).toBeInViewport();
    // a nota abre o resto
    await dialogo.locator("label", { has: page.locator('input[name="estrelas"][value="4"]') }).click();
    await expect(dialogo.locator('[name="comentario"]')).toBeVisible();
    // aberto, o envio continua no rodapé
    await expect(
      dialogo.getByRole("button", { name: "Enviar avaliação" })
    ).toBeInViewport();
  });
});
