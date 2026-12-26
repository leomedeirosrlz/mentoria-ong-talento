import { entrarNaDemo, expect, test } from "../helpers";

// Abrir um material e voltar devolve a biblioteca como estava; no celular os
// alvos da biblioteca têm ao menos 44px. Read-only.

test.describe("demo — biblioteca no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("voltar do documento preserva a busca e a posição", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/materiais");
    const busca = page.getByRole("searchbox", {
      name: "Buscar material de apoio",
    });
    await busca.fill("roteiro");
    const alvo = page.getByRole("link", { name: /Roteiro Semana 9/ });
    await alvo.scrollIntoViewIfNeeded();
    const antes = await page.evaluate(() => window.scrollY);
    expect(antes).toBeGreaterThan(0);

    await alvo.click();
    await expect(page).toHaveURL(/roteiro-encontro-09/);
    await page
      .locator("#conteudo")
      .getByRole("link", { name: "Materiais de apoio" })
      .click();
    await expect(busca).toHaveValue("roteiro");
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(antes - 40);
  });

  test("faixa, grupos e busca têm alvo de toque", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/materiais");
    for (const alvo of [
      page.getByRole("searchbox", { name: "Buscar material de apoio" }),
      page.getByRole("button", { name: "1º encontro", exact: true }),
      page.getByRole("button", { name: /^Guias e apoio/ }),
    ]) {
      const box = await alvo.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(40);
    }
  });
});
