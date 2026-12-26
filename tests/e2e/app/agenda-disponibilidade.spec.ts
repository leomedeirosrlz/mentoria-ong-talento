import {
  appEnvOk,
  atualizarViaServiceRole,
  buscarViaServiceRole,
  expect,
  inserirViaServiceRole,
  loginComSenha,
  relogar,
  test,
} from "../helpers";

// REALIZA-24 — overlay "quem pode nesse dia" na agenda do mentor DPP: as
// células do mês ganham tinta por lado livre (verde = mentor, amarelo =
// mentorado, gradiente diagonal = ambos com período em comum), a legenda
// explica as cores e o detalhe do dia nomeia quem tá livre com o período.
//
// Fixture do scripts/seed-e2e-staging.mjs: mentor …0010 com
// mentor_profiles.disponibilidade {ter,qui,sab + noite} e a mentorada
// …0020 da dupla ativa com {ter,qui + noite} — ter/qui pintam "ambos
// livres", sábado "você livre".
//
// O spec só lia e confiava na convergência do seed — piso quebrado: se a
// grade de qualquer um dos lados (ou a dupla ativa) sai do estado
// esperado — run manual com seed velho, fixture alterada por outro spec,
// retry depois de cleanup — o overlay pinta "você livre" mas nenhuma
// célula cruza os dois lados e "/, ambos livres$/" não casa nada. A
// convenção de piso pede que quem depende de fixture compartilhada
// re-crie o que precisa: o beforeEach abaixo converge as duas grades e a
// dupla ativa via service role (mesmos PATCHes do seed — grade é dado
// aditivo e o guard do mentor_profiles só trava validações).
const IDS = {
  mentor: "e2e00000-0000-4000-8000-000000000010",
  mentorado: "e2e00000-0000-4000-8000-000000000020",
  dupla: "e2e00000-0000-4000-8000-000000000030",
};
const GRADE_MENTOR = { dias: ["ter", "qui", "sab"], periodos: ["noite"] };
const GRADE_MENTORADA = { dias: ["ter", "qui"], periodos: ["noite"] };

const EMAIL = process.env.E2E_MENTOR_EMAIL ?? "";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const COORD_SENHA = process.env.E2E_COORD_PASSWORD ?? "";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

test.describe("agenda — overlay de disponibilidade do mentor (REALIZA-24)", () => {
  test.beforeEach(async ({ page }) => {
    // piso da fixture (ver o cabeçalho): as grades dos dois lados + a
    // dupla DPP ativa — sem elas o overlay não tem o que cruzar
    const [mp] = await buscarViaServiceRole<{ profile_id: string }[]>(
      "mentor_profiles",
      `select=profile_id&profile_id=eq.${IDS.mentor}`
    );
    if (mp) {
      await atualizarViaServiceRole(
        "mentor_profiles",
        `profile_id=eq.${IDS.mentor}`,
        { disponibilidade: GRADE_MENTOR }
      );
    } else {
      await inserirViaServiceRole("mentor_profiles", {
        profile_id: IDS.mentor,
        tipo: "dpp",
        disponibilidade: GRADE_MENTOR,
      });
    }
    await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentorado}`, {
      disponibilidade: GRADE_MENTORADA,
    });
    await atualizarViaServiceRole("duplas", `id=eq.${IDS.dupla}`, {
      status: "ativa",
      trilha: "dpp",
    });
    await loginComSenha(page, EMAIL, SENHA);
  });

  test("mentor liga os horários livres e o dia diz quem pode", async ({
    page,
  }) => {
    await page.goto("/agenda?aba=calendario");
    const chave = page.getByRole("checkbox", { name: "Mostrar horários livres" });
    await expect(chave).not.toBeChecked();
    await expect(page.locator("[data-tinta]")).toHaveCount(0);
    await chave.check();
    await expect(page.locator('[data-tinta="ambos"]').first()).toBeAttached();

    const detalhe = page.locator(
      'section[aria-label="Detalhe do dia selecionado"]'
    );
    await page.getByRole("button", { name: /livres à noite$/ }).first().click();
    await expect(detalhe.getByText(/^Você e .+ livres à noite$/)).toBeVisible();
    // sábado é só do mentor
    await page.getByRole("button", { name: /Você livre à noite$/ }).first().click();
    await expect(detalhe.getByText("Você livre à noite")).toBeVisible();
  });

  test("coordenação não vê overlay — nem na visão de mês", async ({
    page,
  }) => {
    await relogar(page, COORD_EMAIL, COORD_SENHA);
    await page.goto("/agenda?aba=calendario");

    await expect(page.locator('div[role="grid"]')).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: "Mostrar horários livres" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /livre/ })
    ).toHaveCount(0);
    await expect(
      page.locator("[data-tinta]")
    ).toHaveCount(0);
  });
});
