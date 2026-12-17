import {
  agirComConfirma,
  appEnvOk,
  expect,
  loginComSenha,
  test,
} from "../helpers";

// WP7 (REALIZA-140) — a guarda de emissão da jornada: o "Enviar formulário"
// da ficha da dupla NÃO pode entregar os 4 instrumentos da jornada (Visão,
// Metas, PDM, Roda da Vida) — a entrega deles é do mentor pela seção
// Instrumentos da ficha (a action recusa também). O select do dialog filtra
// `ehInstrumento(f.sistema)`; o 360º e os oficiais de bordo seguem
// emissíveis pela coordenação.
//
// Spec read-only: abre o dialog, abre o select e confere a lista — nenhum
// link é gerado (o "Gerar N links" ficaria pra suite de formulários, não
// pra guarda).

const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const COORD_SENHA =
  process.env.E2E_COORD_PASSWORD || process.env.E2E_MENTOR_PASSWORD || "";
const DUPLA_ID =
  process.env.E2E_DUPLA_ID ?? "e2e00000-0000-4000-8000-000000000030";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

test.describe("guarda — Enviar formulário não oferece instrumentos da jornada", () => {
  test("select do dialog filtra Visão/Metas/PDM/Roda e mantém os oficiais", async ({
    page,
  }) => {
    await loginComSenha(page, COORD_EMAIL, COORD_SENHA);
    await page.goto(`/duplas/${DUPLA_ID}`);

    // o Enviar formulário virou item do ⋯ em todo viewport (review 21/11,
    // #9 — a 343 punha em linha no desktop) e abre o dialog controlado.
    // O gesto composto é seguro de repetir
    // a barra mostra até duas rotinas em linha; o envio de formulário fica
    // em linha quando cabe e no ⋯ quando as vagas estão ocupadas
    const inline = page.getByRole("button", {
      name: "Enviar formulário",
      exact: true,
    });
    const mais = page.getByRole("button", { name: "Mais ações da dupla" });
    const dialog = page.getByRole("dialog");
    // Inline primeiro, ⋯ de fallback NO MESMO gesto: logo após o goto a
    // contagem do inline ainda é 0 por um instante (a decisão em-linha ×
    // ⋯ é pós-mount) — decidir o ramo por count() mandava pro menu antes
    // de o inline existir, e o menu, já assentado em-linha, nem tem o
    // item (clique queimando o timeout inteiro). O clique direto no
    // inline espera ele renderizar/hidratar sozinho; se ele nunca
    // aparece (viewport de menu), o teto curto cai pro ⋯ na hora.
    await agirComConfirma(
      async () => {
        try {
          await inline.first().click({ timeout: 5_000 });
        } catch {
          await mais.click({ timeout: 5_000 });
          await page
            .getByRole("menuitem", { name: "Enviar formulário", exact: true })
            .click({ timeout: 5_000 });
        }
      },
      () => dialog.isVisible(),
      30_000
    );
    await expect(
      dialog.getByRole("heading", { name: "Enviar formulário" })
    ).toBeVisible();

    // o SelectTrigger é o botão rotulado pelo Label "Formulário" — o id do
    // label vem do useId da instância (o dialog aparece 2x na ficha)
    const labelId = await dialog
      .getByText("Formulário", { exact: true })
      .getAttribute("id");
    expect(labelId).toBeTruthy();
    const selectTrigger = dialog.locator(
      `button[aria-labelledby="${labelId}"]`
    );
    await agirComConfirma(
      () => selectTrigger.click({ timeout: 5_000 }),
      () => page.getByRole("option").first().isVisible()
    );

    // a guarda: os 4 instrumentos de jornada NUNCA viram opção — a entrega
    // deles é do mentor pela seção Instrumentos da ficha (0080)
    for (const titulo of [
      "Construindo a sua Visão",
      "Definindo Minhas Metas",
      "Plano de Desenvolvimento do Mentorado",
      "Roda da Vida",
    ]) {
      await expect(
        page.getByRole("option", { name: new RegExp(titulo) })
      ).toHaveCount(0);
    }

    // e os oficiais de coordenação seguem emissíveis — as duas 360º de
    // encerramento são seleção válida pra dupla no ambiente de teste
    for (const titulo of [
      "Avaliação Geral de Mentores - 360º",
      "Avaliação Geral de Mentorados - 360º",
    ]) {
      await expect(
        page.getByRole("option", { name: new RegExp(titulo) })
      ).toBeVisible();
    }
  });
});
