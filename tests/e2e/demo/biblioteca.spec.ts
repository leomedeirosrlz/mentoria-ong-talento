import { agirComConfirma, entrarNaDemo, expect, test } from "../helpers";

// A biblioteca responde "o que uso no encontro da vez?": busca no topo, o
// roteiro do jovem, a faixa de encontros e dois grupos. Read-only.

test.describe("demo — biblioteca de materiais", () => {
  test("coordenação: faixa de encontros, grupos e busca por número", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/materiais?aba=biblioteca");

    const bib = page.getByRole("region", { name: "Biblioteca" });
    const quinto = bib.getByRole("button", { name: /^5º encontro/ });
    await agirComConfirma(
      () => quinto.click(),
      async () => (await quinto.getAttribute("aria-pressed")) === "true"
    );
    await expect(bib.getByRole("link", { name: /Roteiro Semana 5/ })).toBeVisible();

    await bib.getByRole("button", { name: /^Guias e apoio/ }).click();
    // documentos nativos abrem a página do app, nunca a rota de arquivo
    await expect(
      bib.getByRole("link", { name: /Guia do Mentor DPP/ })
    ).toHaveAttribute("href", "/materiais/documento/guia-mentor-dpp");

    const busca = page.getByRole("searchbox", {
      name: "Buscar material de apoio",
    });
    const achados = page.getByRole("region", { name: "Resultado da busca" });
    await busca.fill("6");
    await expect(achados.getByRole("link", { name: /Roteiro Semana 6/ })).toBeVisible();
    await expect(achados.getByRole("link", { name: /Roteiro Semana 16/ })).toHaveCount(0);
    await busca.fill("guia do mentor");
    await expect(achados.getByRole("link", { name: /Guia do Mentor DPP/ })).toBeVisible();
    await busca.fill("zzz impossível");
    await expect(page.getByText(/Nenhum material com/)).toBeVisible();

    await page.goto("/materiais/documento/nao-existe");
    await expect(page.getByText(/não encontrada|not found/i).first()).toBeVisible();
  });

  test("mentor: o roteiro do encontro de cada jovem", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/materiais");

    const resumo = page.getByRole("region", { name: "Resumo da biblioteca" });
    // o passo do jovem, não a semana da turma
    await expect(resumo.getByText(/Para o 4º encontro com Matheus/)).toBeVisible();
    await expect(
      resumo.getByRole("link", { name: "Abrir roteiro" })
    ).toHaveAttribute("href", "/materiais/documento/roteiro-encontro-04");
    await resumo
      .getByRole("button", { name: "Também: 5º encontro com Bia" })
      .click();
    await expect(resumo.getByRole("link", { name: "Abrir roteiro" })).toHaveCount(2);

    // mensagens prontas, com copiar
    await resumo.getByRole("button", { name: /^Para mandar ao jovem/ }).click();
    await expect(
      resumo.getByRole("button", { name: /^Copiar mensagem/ })
    ).toHaveCount(3);
  });
});
