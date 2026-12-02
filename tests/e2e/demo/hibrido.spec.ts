import { entrarNaDemo, expect, test } from "../helpers";

// REALIZA-149/150 (WP6b) — a persona mentor_dpp (Ricardo) é HÍBRIDA no
// dataset: role primário DPP + papel efetivo mentor_especialista em
// profile_papeis. O edge case da auditoria: antes do WP6b, todas as
// decisões de superfície liam só o primário e o lado especialista dele
// sumia — sem mural na home e sem editor de horários.
// Público, sem writes: vale em qualquer deploy, produção inclusive.

test("rótulo do híbrido: picker e DemoBar dizem 'DPP + especialista'", async ({
  page,
}) => {
  // a persona DPP da demo carrega os dois papéis — o card rotula composto
  // pra ninguém achar que um DPP puro enxerga o mural de especialista
  await page.goto("/demo");
  const card = page.getByRole("button", { name: /Mentor DPP \+ especialista/ });
  await expect(card.getByText("Ricardo Tavares")).toBeVisible();
  await expect(card.getByText(/mentor híbrido/)).toBeVisible();

  // a pill da DemoBar segue o mesmo rótulo depois de entrar
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/");
  await expect(
    page.getByText(/Demo · Mentor DPP \+ especialista/).first()
  ).toBeVisible();
});

test("home do híbrido: mural de especialista monta junto com a visão DPP", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/");

  // o mural que só existia pro especialista puro — o híbrido recebe e
  // responde pedidos. Com a correção da grade, todo papel especialista
  // recebe o mural já aberto — clicar no summary fecha; o broadcast da
  // Dandara fica visível sem ação de descoberta
  const mural = page.locator("details#mural-especialista");
  await expect(mural).toBeAttached();
  await expect(
    mural.getByRole("heading", { name: /Pedidos de especialista \(\d+\)/ })
  ).toBeVisible();
  await expect(mural).toHaveJSProperty("open", true);
  await expect(mural.getByText(/Dandara/).first()).toBeVisible();
  await mural.locator("summary").click();
  await expect(mural).not.toHaveJSProperty("open", true);
});

test("agenda do híbrido sem trilha: sem aba Especialista, horários no perfil", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/agenda");

  // REALIZA-207: a aba Especialista só existe com trilha pra mostrar. O
  // Ricardo é especialista sem trilha ativa → a agenda é só a do ciclo DPP
  // (REALIZA-246: a visão entrou na mesma tablist dos modos — a barra
  // simplesmente não tem a aba)
  await expect(
    page
      .getByRole("tablist", { name: "Modos da agenda" })
      .getByRole("tab", { name: "Especialista" })
  ).toHaveCount(0);
  // a âncora do modo é a aba selecionada (a faixa "Minha agenda" saiu na
  // 488 — as seções da agenda são Hoje/Amanhã/Próximos)
  const minhaAgenda = page
    .getByRole("tablist", { name: "Modos da agenda" })
    .getByRole("tab", { name: "Minha agenda" });
  await expect(minhaAgenda).toHaveAttribute("aria-selected", "true");

  // ?visao=especialista cai mudo na visão DPP (sem banner de erro: ele é
  // especialista, só não tem o que mostrar ali)
  await page.goto("/agenda?visao=especialista");
  await expect(minhaAgenda).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/não se aplica ao seu papel/)).toHaveCount(0);

  // os horários de especialista seguem editáveis: moram no perfil
  await page.goto("/perfil#horarios");
  await expect(
    page.locator("#horarios").getByRole("heading", {
      name: "Quando você pode atender",
    })
  ).toBeVisible();
});

test("agenda do híbrido: ?visao= fora do vocabulário vale como ausente", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/agenda?visao=foo");

  // valor inválido cai no default do papel primário (DPP), não numa visão
  // quebrada nem num redirect
  await expect(
    page
      .getByRole("tablist", { name: "Modos da agenda" })
      .getByRole("tab", { name: "Minha agenda" })
  ).toHaveAttribute("aria-selected", "true");
});

test("duplas do híbrido: seção DPP presente (esp aparece quando houver trilha)", async ({
  page,
}) => {
  await entrarNaDemo(page, "mentor_dpp");
  await page.goto("/duplas");

  // Ricardo tem duplas DPP ativas — a visão híbrida renderiza a seção dele
  // por trilha; a seção especialista só entra quando existir dupla dela
  await expect(
    page.getByRole("heading", { name: "Minhas duplas" })
  ).toBeVisible();
});
