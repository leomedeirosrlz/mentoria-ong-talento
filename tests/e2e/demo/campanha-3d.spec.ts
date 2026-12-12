import { entrarNaDemo, expect, test } from "../helpers";

test("prévia sem WebGL2 mantém as fotos e não tenta baixar modelos", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(alvo, canvas, args) {
        return args[0] === "webgl2" ? null : Reflect.apply(alvo, canvas, args);
      },
    });
  });
  const modelos: string[] = [];
  page.on("request", req => {
    if (new URL(req.url()).pathname.endsWith(".glb")) modelos.push(req.url());
  });
  await page.goto("/demo/campanha-031#pagina-adulto");
  const vitrine = page.locator("#pagina-adulto [data-vitrine-kit]");
  await expect(vitrine.locator("figcaption")).toContainText("Neste aparelho");
  await expect(vitrine.locator("img")).toBeVisible();
  await expect(vitrine.locator("canvas")).toHaveCount(0);
  expect(modelos).toEqual([]);
});

test("prévia sem persona desenha o kit completo sem abrir as rotas da campanha", async ({ page }) => {
  const modelos = new Set<string>();
  page.on("response", res => {
    const url = new URL(res.url());
    if (res.ok() && url.pathname.endsWith(".glb")) modelos.add(url.pathname);
  });
  await page.goto("/demo/campanha-031#pagina-adulto");
  const adulto = page.locator("#pagina-adulto");
  await adulto.getByRole("button", { name: /kit completo/i }).first().click();
  const completo = adulto.locator('[data-vitrine-kit="completo"]');
  await expect(completo.getByRole("group", { name: "Controles da câmera 3D" })).toBeVisible({ timeout: 15000 });
  await expect(completo).toHaveAttribute("data-nivel", "T2");
  expect(modelos).toEqual(new Set(["cde78", "cjk01-estojo", "cjk01-canetas", "cpo86"]
    .map(nome => `/demo/campanha-031/3d/${nome}.glb`)));
  const cookies = await page.context().cookies();
  expect(cookies.some(c => c.name === "demo_role")).toBe(false);
  for (const rota of ["/campanha", "/jovem/campanha", ...[...modelos].map(p => p.slice("/demo".length))]) {
    const res = await page.request.get(rota, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(new URL(res.headers().location, res.url()).pathname).toBe("/login");
  }
});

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
    const gl = await page.evaluate(() => {
      const ctx = document.createElement("canvas").getContext("webgl2");
      ctx?.getExtension("WEBGL_lose_context")?.loseContext();
      return Boolean(ctx);
    });
    test.info().annotations.push({ type: "vitrine", description: gl ? "WebGL2" : "foto" });
    if (gl) {
      await expect(vitrine.getByRole("group", { name: "Controles da câmera 3D" })).toBeVisible({ timeout: 15000 });
      test.info().annotations.push({ type: destino, description: await vitrine.getAttribute("data-nivel") ?? "" });
      expect(modelos.length).toBeGreaterThan(0);
    } else {
      await expect(vitrine.locator("img")).toBeVisible();
      await expect(vitrine.locator("canvas")).toHaveCount(0);
    }
  });
}
