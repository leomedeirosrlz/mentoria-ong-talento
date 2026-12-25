import { entrarNaDemo, expect, test } from "../helpers";

// Trocar o papel muda o acesso na hora e, ao sair de mentor, apaga a ficha de
// mentor. Escolher na lista só mostra a consequência; quem grava é o botão
// com o verbo. Na demo a gravação responde com o aviso de demonstração, que
// aqui serve de prova de que a ação foi (ou não foi) chamada.

test("alterar papel mostra a consequência e só grava ao confirmar", async ({
  page,
}) => {
  await entrarNaDemo(page, "coordenacao");
  await page.goto("/pessoas");

  await page.getByRole("button", { name: /Ações.*André Rocha/ }).click();
  await page.getByRole("menuitem", { name: "Alterar papel" }).click();
  const dialog = page.getByRole("dialog", { name: /Alterar papel/ });
  await expect(dialog).toBeVisible();
  const papel = dialog.getByRole("combobox");
  const papelAtual = (await papel.textContent())!;
  const avisoDemo = page.getByText(/Modo demonstração/);

  await papel.click();
  await page.getByRole("option", { name: "Coordenação", exact: true }).click();
  await expect(dialog.getByText(/A ficha de mentor é apagada/)).toBeVisible();
  const confirmar = dialog.getByRole("button", {
    name: "Dar acesso de coordenação",
  });
  await expect(confirmar).toBeEnabled();
  await expect(avisoDemo).toHaveCount(0);

  // desistir devolve o papel de antes sem chamar nada
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(confirmar).toHaveCount(0);
  await expect(papel).toHaveText(papelAtual);
  await expect(avisoDemo).toHaveCount(0);

  await papel.click();
  await page.getByRole("option", { name: "Coordenação", exact: true }).click();
  await confirmar.click();
  await expect(avisoDemo).toBeVisible();
});
