import {
  appEnvOk,
  buscarViaServiceRole,
  expect,
  inserirViaServiceRole,
  limparViaServiceRole,
  loginComSenha,
  test,
} from "../helpers";

// Home da especialista sem trilhas: o empty state depende da grade real.
// usa o esp2 da fixture — especialista sem duplas — e restaura a janela
// quinta 19–21 ao final de cada cenário. Screenshots são evidência visual da
// pendência/ativação em desktop e mobile.

const ESP2_EMAIL = process.env.E2E_ESP2_EMAIL ?? "esp2-e2e@realiza.test";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const ESP2_PROFILE = "e2e00000-0000-4000-8000-0000000000c0";
const GRADE_ESP2 = "e2e00000-0000-4000-8000-0000000000e1";
const SHOTS = "test-results/especialista-grade";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

async function restaurarGradeEsp2() {
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP2_PROFILE}&id=not.eq.${GRADE_ESP2}`
  );
  const [fixture] = await buscarViaServiceRole<{ id: string }[]>(
    "especialista_grade",
    `select=id&id=eq.${GRADE_ESP2}`
  );
  if (!fixture) {
    await inserirViaServiceRole("especialista_grade", {
      id: GRADE_ESP2,
      profile_id: ESP2_PROFILE,
      dia_semana: 4,
      hora_inicio: "19:00",
      hora_fim: "21:00",
    });
  }
}

test.afterEach(async () => {
  await restaurarGradeEsp2();
});

test("home vazia sem grade: pendência honesta, CTA de configuração e mural antes dos chamados", async ({
  page,
}) => {
  await limparViaServiceRole(
    "especialista_grade",
    `profile_id=eq.${ESP2_PROFILE}`
  );
  await loginComSenha(page, ESP2_EMAIL, SENHA);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  await expect(
    page.getByText("Você ainda não tem trilhas de mentoria especializada.")
  ).toBeVisible();
  await expect(
    page.getByText(/Os jovens só conseguem marcar sessões depois que você abrir/)
  ).toBeVisible();
  const cta = page.getByRole("link", { name: "Configurar horários" });
  await expect(cta).toHaveAttribute("href", "/perfil#horarios");

  const ordem = await page.evaluate(() => {
    const texto = document.body.innerText;
    return {
      mural: texto.indexOf("Pedidos de especialista"),
      chamados: texto.indexOf("Meus chamados"),
    };
  });
  expect(ordem.mural).toBeGreaterThanOrEqual(0);
  expect(ordem.chamados).toBeGreaterThanOrEqual(0);
  expect(ordem.mural).toBeLessThan(ordem.chamados);
  await expect(page.locator("#mural-especialista")).toHaveJSProperty("open", true);
  await page.screenshot({
    path: `${SHOTS}/09-home-especialista-grade-vazia-desktop.png`,
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${SHOTS}/10-home-especialista-grade-vazia-mobile.png`,
    fullPage: true,
  });
});

test("home vazia com grade: estado ativo honesto e CTA pro mural", async ({
  page,
}) => {
  await restaurarGradeEsp2();
  await loginComSenha(page, ESP2_EMAIL, SENHA);
  await page.goto("/");

  await expect(
    page.getByText("Você ainda não tem trilhas de mentoria especializada.")
  ).toBeVisible();
  await expect(
    page.getByText(/Seus horários estão abertos\. Quando chegar um pedido/)
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver pedidos" })).toHaveAttribute(
    "href",
    "/#mural-especialista"
  );
  await page.screenshot({
    path: `${SHOTS}/11-home-especialista-grade-preenchida-desktop.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${SHOTS}/13-home-especialista-grade-preenchida-mobile.png`,
    fullPage: true,
  });
});
