import { entrarNaDemo, expect, test } from "../helpers";

// "Registrar" do mentor abre o formulário (nunca a ficha rolando), o Voltar
// devolve pra tela de origem e a âncora antiga dos lembretes segue valendo.
const DUPLA_T2C = "de000000-0000-4000-8000-000000001549";

test.describe("demo — atalhos de registro", () => {
  for (const origem of ["/duplas", "/agenda", "/agenda?aba=por-mentorado"]) {
    test(`de ${origem}: abre o formulário e Voltar devolve`, async ({ page }) => {
      await entrarNaDemo(page, "mentor_dpp");
      await page.goto(origem);
      // na agenda o registro atrasado mora na faixa de pendências
      const faixa = page.getByRole("button", { name: /pendências anteriores/ });
      if (origem === "/agenda") await faixa.click();
      const botao = page
        .getByRole("link", { name: /^(Registrar( \d+º)? encontro|Já terminou\? Registrar)$/ })
        .first();
      await botao.click();
      await expect(page).toHaveURL(/\/duplas\/[^/]+\/registrar\/[^/?]+\?de=/);
      await expect(page.getByTestId("registro-form")).toBeVisible();
      await page.getByRole("button", { name: "Voltar" }).click();
      await expect(page).toHaveURL(new RegExp(`${origem.replace("?", "\\?")}$`));
    });
  }

  test("o link antigo #registrar- abre o formulário visível e com foco", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto(`/duplas/${DUPLA_T2C}?aba=encontros`);
    const cta = page.getByRole("link", { name: "Registrar 2º encontro" }).first();
    const href = await cta.getAttribute("href");
    const id = href!.match(/registrar\/([^?]+)/)![1];

    await page.goto("/");
    await page.goto(`/duplas/${DUPLA_T2C}#registrar-${id}`);
    const painel = page.locator(`#registro-form-${id}`);
    await expect(painel.getByTestId("registro-form")).toBeInViewport();
    await expect
      .poll(() => painel.evaluate((el) => el.contains(document.activeElement)))
      .toBe(true);
  });
});
