import { agirComConfirma, entrarNaDemo, expect, test } from "../helpers";

// REALIZA-413 — indicador de leitura nos materiais: check discreto na linha
// do card da semana e selo "lido" na meta da biblioteca. A marca é
// automática na abertura (a página do doc grava na montagem; o clique cobre
// arquivo e link externo) e persiste na sessão demo via cookie. O estado
// mora no cookie da sessão — read-only no dataset, seguro em qualquer
// ambiente.

test.describe("demo — leitura de materiais (REALIZA-413)", () => {
  test("mentor: lidos marcados, abrir marca e o reload mantém", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/materiais?aba=biblioteca");

    // baseline da persona: guia e roteiros 1 a 4 já lidos; o 5º não
    const bib = page.getByRole("region", { name: "Resumo da biblioteca" });
    const apoio = bib.getByRole("button", { name: /^Guias e apoio/ });
    await agirComConfirma(
      () => apoio.click(),
      async () => (await apoio.getAttribute("aria-expanded")) === "true"
    );
    await expect(
      bib.getByRole("link", { name: /Guia do Mentor DPP/ })
    ).toHaveAccessibleName(/lido/i);

    await bib
      .getByRole("button", { name: "Também: 5º encontro com Bia" })
      .click();
    const roteiro = bib.locator(
      'a[href="/materiais/documento/roteiro-encontro-05"]'
    );
    await expect(roteiro).toBeVisible();
    await expect(roteiro).not.toHaveAccessibleName(/lido/i);

    // abrir marca: a página do doc grava a leitura na montagem
    await roteiro.click();
    await expect(page).toHaveURL(/\/materiais\/documento\//);

    // de volta (grupos como estavam), o já lido aparece e segue no reload
    await page.goto("/materiais?aba=biblioteca");
    const seis = bib.getByRole("button", { name: /^5º encontro/ });
    await agirComConfirma(
      () => seis.click(),
      async () => (await seis.getAttribute("aria-pressed")) === "true"
    );
    await expect(
      bib.getByRole("link", { name: /Roteiro Semana 5/ }).first()
    ).toHaveAccessibleName(/lido/i);
  });
});
