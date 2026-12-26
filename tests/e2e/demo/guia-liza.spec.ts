import type { Locator, Page } from "@playwright/test";
import { entrarNaDemo, expect, test } from "../helpers";

// Guia da Liza (spec 038) na demo: a pedido por `?guia=` e pela Ajuda, e
// sozinho só logo depois do cadastro de mentor DPP. A régua de quando abrir
// é unitária (tests/guia-liza.test.ts).

const DUPLA_OK = "de000000-0000-4000-8000-000000001537"; // Ricardo × Ana
const TELAS = [
  { nome: "desktop", viewport: { width: 1280, height: 900 } },
  { nome: "390px", viewport: { width: 390, height: 844 } },
];

// o sr-only ", guia" é um span à parte: o nome computado pode levar um espaço
const balao = (page: Page) =>
  page.getByRole("dialog", { name: /^Liza\s*, guia/ });

/** Avança pelo "Próximo" até o "Entendi", conferindo a contagem lida. */
async function ateOFim(guia: Locator) {
  const proximo = guia.getByRole("button", { name: "Próximo" });
  const contagem = guia.getByText(/^\d+ de \d+$/);
  const total = Number((await contagem.innerText()).split(" de ")[1]);
  expect(total).toBeGreaterThan(1);
  for (let k = 1; k < total; k++) {
    await expect(contagem).toHaveText(`${k} de ${total}`);
    await proximo.click();
  }
  await expect(contagem).toHaveText(`${total} de ${total}`);
  await guia.getByRole("button", { name: "Entendi" }).click();
  await expect(guia).toHaveCount(0);
}

/** O foco volta pro que era apontado (ou pro conteúdo), nunca pro nada. */
async function focoNaoSePerdeu(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => !!document.activeElement?.closest("[data-guia], #conteudo")
      )
    )
    .toBe(true);
}

/** O motor é baixado sob demanda e espera a página assentar (até 5s no
 *  automático): só uma janela que expira prova que nada abriu. */
async function nadaAbre(page: Page) {
  await expect(
    balao(page).waitFor({ state: "visible", timeout: 6_000 })
  ).rejects.toThrow();
}

for (const tela of TELAS) {
  test.describe(`demo — guia da Liza a pedido (${tela.nome})`, () => {
    test.use({ viewport: tela.viewport });

    test("?guia=inicio abre, avança até o fim e fecha", async ({ page }) => {
      await entrarNaDemo(page, "mentor_dpp");
      await page.goto("/?guia=inicio");
      await expect(balao(page)).toBeVisible({ timeout: 15_000 });
      // o parâmetro é consumido: recarregar não repete o pedido
      await expect(page).not.toHaveURL(/guia=/);
      await ateOFim(balao(page));
      await focoNaoSePerdeu(page);
    });

    test("Ajuda, agendar um encontro: o toque no botão real abre o formulário com a dica", async ({
      page,
    }) => {
      await entrarNaDemo(page, "mentor_dpp");
      await page.goto("/ajuda");
      await page.getByRole("button", { name: "A Liza mostra na tela" }).click();
      await page
        .getByRole("link", { name: "Me mostra: agendar um encontro" })
        .click();
      await expect(balao(page)).toBeVisible({ timeout: 15_000 });
      // quem avança é o toque no elemento: não há botão que compita
      await expect(
        balao(page).getByRole("button", { name: /^(Próximo|Entendi)$/ })
      ).toHaveCount(0);
      await page.locator('[data-guia~="agendar"]:visible').first().click();

      const formulario = page
        .getByRole("dialog")
        .filter({ has: page.getByRole("note", { name: "Dica da Liza" }) });
      await expect(formulario).toBeVisible();
      await expect(balao(page)).toHaveCount(0);
      await formulario
        .getByRole("note", { name: "Dica da Liza" })
        .getByRole("button", { name: "Entendi" })
        .click();
      await expect(
        page.getByRole("note", { name: "Dica da Liza" })
      ).toHaveCount(0);
      // dispensar a fala não fecha o formulário
      await expect(page.getByRole("dialog")).toBeVisible();
    });
  });
}

test.describe("demo — guia da Liza, saídas", () => {
  test("Pular e Esc fecham sem perder o foco", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    for (const sair of [
      () => balao(page).getByRole("button", { name: "Pular" }).click(),
      () => page.keyboard.press("Escape"),
    ]) {
      await page.goto("/?guia=inicio");
      await expect(balao(page)).toBeFocused({ timeout: 15_000 });
      await sair();
      await expect(balao(page)).toHaveCount(0);
      await focoNaoSePerdeu(page);
    }
  });

  test("?guia=dupla abre na ficha e percorre as paradas", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto(`/duplas/${DUPLA_OK}?guia=dupla`);
    await expect(balao(page)).toBeVisible({ timeout: 15_000 });
    await ateOFim(balao(page));
    await focoNaoSePerdeu(page);
  });
});

test.describe("demo — guia da Liza, abertura sozinha", () => {
  test.use({ guiaAutomatico: true });

  test("persona madura: nada abre sozinho", async ({ page }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/");
    await nadaAbre(page);
    await page.goto(`/duplas/${DUPLA_OK}`);
    await nadaAbre(page);
  });

  for (const tela of TELAS) {
    test(`fim do cadastro de mentor: abre uma vez e não volta ao recarregar (${tela.nome})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize(tela.viewport);
      await page.goto("/demo");
      await page
        .context()
        .addCookies([
          { name: "demo_role", value: "mentor_dpp", url: page.url() },
        ]);
      await page.goto("/");

      // Ricardo é híbrido: sem atalho "Concluir agora" enquanto não abrir um
      // horário de especialista, então o wizard é percorrido inteiro
      const progresso = page.getByRole("progressbar");
      const fim = page.getByRole("button", { name: "Começar", exact: true });
      const boasVindas = page.getByRole("heading", { name: /Boas-vindas/ });
      await expect(boasVindas).toBeVisible();
      for (let i = 0; i < 20; i++) {
        const rotulo = await progresso.getAttribute("aria-label");
        const [, atual, total] = rotulo!.match(/Passo (\d+) de (\d+)/)!;
        if (atual === total) break;
        const grade = page.getByRole("heading", {
          name: "Quando você pode atender",
        });
        if (await grade.isVisible()) {
          await page.getByRole("button", { name: "Segunda" }).click();
          await page.getByRole("button", { name: /^Adicionar segunda/ }).click();
          await expect(page.getByText(/^Segundas /)).toBeVisible();
        }
        const depois = page.getByRole("button", { name: "Assinar depois" });
        const avancar = (await depois.isVisible())
          ? depois
          : page.getByRole("button", { name: /^(Continuar|Começar)$/ });
        // clique antes da hidratação não faz nada: repete até o passo mudar
        await expect(async () => {
          if ((await progresso.getAttribute("aria-label")) === rotulo)
            await avancar.click();
          await expect(progresso).not.toHaveAttribute("aria-label", rotulo!, {
            timeout: 2_000,
          });
        }).toPass();
      }
      await fim.click();

      await expect(balao(page)).toBeVisible({ timeout: 20_000 });
      await balao(page).getByRole("button", { name: "Pular" }).click();
      await expect(balao(page)).toHaveCount(0);
      await page.reload();
      await nadaAbre(page);
    });
  }
});
