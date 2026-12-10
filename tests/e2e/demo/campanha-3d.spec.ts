import { entrarNaDemo, expect, test } from "../helpers";

for (const papel of ["mentor_dpp", "mentorado"] as const) {
  test(`3D da campanha de ${papel} fica na página dedicada, fora da home`, async ({ page }) => {
    const jovem = papel === "mentorado";
    const modelos: string[] = [];
    page.on("request", req => {
      if (new URL(req.url()).pathname.endsWith(".glb")) modelos.push(req.url());
    });
    await entrarNaDemo(page, papel);
    await page.goto(jovem ? "/jovem" : "/");
    const destino = jovem ? "/jovem/campanha" : "/campanha";
    await expect(page.locator(`main a[href="${destino}"]`).first()).toBeAttached();
    await expect(page.locator("[data-vitrine-kit]")).toHaveCount(0);
    expect(modelos).toHaveLength(0);

    await page.goto(destino);
    const vitrine = page.locator("[data-vitrine-kit]");
    await expect(vitrine).toBeVisible();
    await vitrine.getByRole("button", { name: "Caderneta" }).click();
    const gl = await page.evaluate(() => {
      const ctx = document.createElement("canvas").getContext("webgl2");
      ctx?.getExtension("WEBGL_lose_context")?.loseContext();
      return Boolean(ctx);
    });
    test.info().annotations.push({ type: "vitrine", description: gl ? "WebGL2" : "foto" });
    if (gl) {
      const ativar = vitrine.getByRole("button", { name: "Ver em 3D" });
      if (await ativar.isVisible()) await ativar.click();
      await expect(vitrine.getByRole("group", { name: "Controles da câmera 3D" })).toBeVisible();
      expect(modelos.length).toBeGreaterThan(0);
    } else {
      await expect(vitrine.locator("img")).toBeVisible();
      await expect(vitrine.locator("canvas")).toHaveCount(0);
    }
  });
}
