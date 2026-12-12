import fs from "node:fs";
import { entrarNaDemo, expect, test } from "../helpers";

const paginaRetro = (params: string) => `/demo/minha-retrospectiva?${params}`;

const cenarios = [
  ["completo", "guardei algumas"],
  ["comecando", "lembra do seu"],
  ["poster", "guardei algumas"],
] as const;

test.describe("demo — minha retrospectiva", () => {
  for (const papel of ["mentorado", "mentor_dpp", "mentor_especialista"] as const) {
    test(`home de ${papel} convida para a edição demo`, async ({ page }) => {
      await entrarNaDemo(page, papel);
      await page.goto(papel === "mentorado" ? "/jovem" : "/");
      const convite = page.locator('[data-destaque-card="retrospectiva"]');
      await expect(convite).toBeVisible();
      await expect(convite.getByRole("link")).toHaveAttribute("href", "/demo/minha-retrospectiva");
    });
  }
  test("setas do desktop voltam ao primeiro banner e permitem avançar novamente", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrarNaDemo(page, "mentor_especialista");
    await page.goto("/");
    const regiao = page.getByRole("region", { name: "Destaques e avisos" });
    const trilho = regiao.locator("[data-trilho-destaques]");
    const avancar = regiao.getByRole("button", { name: "Próximo destaque" });
    const voltar = regiao.getByRole("button", { name: "Destaque anterior" });
    for (let i = 0; i < 2; i++) {
      await avancar.click();
      await expect.poll(() => trilho.evaluate(el => el.scrollLeft)).toBeGreaterThan(20);
      await voltar.click();
      await expect.poll(() => trilho.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1);
      await expect(voltar).toBeDisabled();
      await expect(avancar).toBeEnabled();
    }
  });

  test("arrastar durante a troca não prende as setas do banner", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/");
    const regiao = page.getByRole("region", { name: "Destaques e avisos" });
    const trilho = regiao.locator("[data-trilho-destaques]");
    const avancar = regiao.getByRole("button", { name: "Próximo destaque" });
    const voltar = regiao.getByRole("button", { name: "Destaque anterior" });
    await avancar.click();
    await expect.poll(() => trilho.evaluate(el => el.scrollLeft)).toBeGreaterThan(5);
    const caixa = (await trilho.boundingBox())!;
    const x = caixa.x + caixa.width * 0.15, y = caixa.y + caixa.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + caixa.width * 0.8, y, { steps: 6 });
    await page.mouse.up();
    // O snap pode terminar em qualquer um dos dois. A seta deve refletir
    // o slide realmente visível, não o último destino programado.
    await expect.poll(() => regiao.evaluate(el => {
      const lista = el.querySelector<HTMLElement>("[data-trilho-destaques]")!;
      const segundo = lista.querySelectorAll("li")[1];
      const id = lista.scrollLeft > segundo.offsetWidth / 2 ? 1 : 0;
      return el.querySelectorAll('[aria-label^="Ir para destaque"]')[id]?.getAttribute("aria-current");
    })).toBe("true");
    if (await voltar.isEnabled()) await voltar.click();
    else {
      await avancar.click();
      await voltar.click();
    }
    await expect.poll(() => trilho.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1);
    await expect(avancar).toBeEnabled();
  });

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
    // Na exportação 2x o canto mantém os pixels opacos do prisma original.
    const cantos = await page.evaluate(async (base64) => {
      async function amostra(src: string) {
        const img = new Image();
        img.src = src;
        await img.decode();
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        return [...ctx.getImageData(45, 28, 1, 1).data, ctx.getImageData(0, 0, 1, 1).data[3]];
      }
      return Promise.all([amostra(`data:image/png;base64,${base64}`), amostra("/banners/retrospectiva-prisma.webp")]);
    }, png.toString("base64"));
    expect(cantos[0]).toEqual(cantos[1]);
  });
});
