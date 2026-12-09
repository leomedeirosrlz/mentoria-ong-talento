import fs from "node:fs";
import { expect, test } from "../helpers";

const paginaRetro = (params: string) => `/demo/minha-retrospectiva?${params}`;

const cenarios = [
  ["completo", "guardei algumas"],
  ["comecando", "lembra do seu"],
  ["poster", "guardei algumas"],
] as const;

test.describe("demo — minha retrospectiva", () => {
  for (const [estado, trecho] of cenarios) {
    test(`estado=${estado} abre a edição esperada`, async ({ page }) => {
      await page.goto(paginaRetro(`estado=${estado}&backend=poster`));

      await expect(
        page.getByRole("main", { name: "Minha retrospectiva" })
      ).toBeVisible();
      await expect(page.getByText(trecho)).toBeVisible();
      if (estado === "completo") {
        await expect(page.getByText("Role pra continuar")).toBeVisible();
        await expect(page.getByText("Deslize pra cima")).toBeHidden();
      }
    });
  }

  test("estado=poster cai no backend poster mesmo sem override explícito", async ({
    page,
  }) => {
    await page.goto(paginaRetro("estado=poster"));

    await expect(page.locator('[data-retro-backend="poster"]')).toBeAttached();
    await expect(page.getByText("guardei algumas")).toBeVisible();
  });


  test("exporta o PNG 9:16 em 1080x1920 no backend poster, sem GPU", async ({
    page,
  }) => {
    await page.goto(
      paginaRetro("estado=completo&backend=poster&cena=card")
    );

    await expect(page.locator('[data-retro-backend="poster"]')).toBeAttached();
    const arte = page.locator('canvas[data-arte="resumo"]').first();
    await expect(arte).toHaveAttribute("data-pronto", "true");
    const tamanho = await arte.evaluate((canvas) => ({
      width: (canvas as HTMLCanvasElement).width,
      height: (canvas as HTMLCanvasElement).height,
    }));
    expect(tamanho).toEqual({ width: 1080, height: 1920 });

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Salvar PNG/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("realiza-resumo-9x16.png");

    const arquivo = await download.path();
    const png = fs.readFileSync(arquivo);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1080);
    expect(png.readUInt32BE(20)).toBe(1920);
  });
});
