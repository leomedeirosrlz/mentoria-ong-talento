import { entrarNaDemo, expect, test } from "../helpers";

// Spec 035 — superfície demo do cadastro dinâmico. Nada aqui escreve no
// backend: a única mutation exercitada é o guard que devolve DEMO_MSG.
const DEMO_MSG = "Modo demonstração. Nada é gravado de verdade.";
const TOKEN_RICARDO = "de000000-0000-4000-8000-000000013318";

async function abrirModalCadastro(page: Parameters<typeof entrarNaDemo>[0]) {
  const card = page.locator('[data-destaque-card="cadastro-dinamico"]');
  await expect(card).toBeVisible();
  await card.locator("button").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("demo — cadastro dinâmico (Spec 035)", () => {
  test("supervisor com lacuna abre o modal pela Home e a escrita é bloqueada", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/");

    const dialog = await abrirModalCadastro(page);
    await expect(
      dialog.getByRole("heading", { name: /Complete seu cadastro|Complete seu endereço/ })
    ).toBeVisible();
    await expect(dialog.getByText(/RG|CPF|responsável/i)).toHaveCount(0);

    await dialog.locator("#end_logradouro").fill("Rua de Teste");
    await dialog.locator("#end_numero").fill("123");
    await dialog.locator("#end_bairro").fill("Centro");
    await dialog.locator("#end_cidade").fill("São Paulo");
    await dialog.locator("#end_uf").fill("SP");
    await dialog.locator("#end_cep").fill("01001-000");
    await dialog.getByRole("button", { name: /Salvar alterações|Salvar endereço/ }).click();

    await expect(dialog.getByRole("alert")).toHaveText(DEMO_MSG, { timeout: 15_000 });
    await expect(dialog).toBeVisible();
  });

  test("seção fixa #endereco de /perfil mostra pendência e modo exterior", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/perfil#endereco");

    const secao = page.locator("#endereco");
    await expect(secao.getByRole("heading", { name: "Endereço" })).toBeVisible();
    await expect(secao.getByText("pendente")).toBeVisible();
    await expect(secao).not.toContainText(/RG|CPF/);

    await page.getByRole("button", { name: "Editar endereço" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByText("Moro fora do Brasil").click();
    await expect(dialog.getByLabel("CEP", { exact: true })).toHaveCount(0);
    await expect(dialog.getByLabel("UF")).toHaveCount(0);
    await expect(dialog.getByLabel("Cidade e país")).toBeVisible();
    await expect(dialog.getByLabel("Logradouro")).toHaveCount(0);
  });

  test("seção fixa #endereco de /jovem/perfil protege o responsável", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/perfil#endereco");

    const secao = page.locator("#endereco");
    await expect(secao.getByRole("button", { name: /^Endereço/ })).toBeVisible();
    await expect(secao).not.toContainText("não altera os dados do responsável");
    await expect(secao).not.toContainText(/RG|CPF/);
    await secao.getByRole("button", { name: /^Endereço/ }).click();
    const folha = page.getByRole("dialog", { name: "Endereço" });
    await expect(folha.locator('[name="cep"]')).toBeFocused();
    await expect(folha.locator('[name="rg"], [name="cpf"]')).toHaveCount(0);
  });

  test("regressão demo de /assinar: BR preenchido e toggle exterior sem CEP/UF", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto(`/assinar/${TOKEN_RICARDO}`);

    await expect(page.locator("#cep")).toHaveValue("01412-100");
    await expect(page.locator("#logradouro")).toHaveValue("Rua Augusta");
    await expect(page.locator("#uf")).toHaveValue("SP");

    await page.getByText("Moro fora do Brasil").click();
    await expect(page.locator("#cep")).toHaveCount(0);
    await expect(page.locator("#uf")).toHaveCount(0);
    await expect(page.getByLabel("Cidade e país")).toBeVisible();
    await expect(page.getByLabel("Logradouro")).toHaveCount(0);
  });
});
