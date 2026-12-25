// Card "Para ficar em dia" (REALIZA-397/513/518) na aba Agora da ficha.
// 518: o card é LEITURA pra todo mundo — o gesto inteiro (ritmo, recesso,
// grade, confirmar) mora na superfície "Combinar o plano", uma pergunta
// por tela. Staff abre a superfície mas o recesso lá dentro é só leitura:
// a decisão é da dupla. O dataset é evergreen e ancora a T1 sempre na
// semana do 5º encontro: a matemática exata conversa/recuperação fica nos
// testes unitários com relógio fixo, enquanto este e2e cobre a superfície
// real do card, o recesso pendente/decidido e os CTAs sem depender do dia
// do run. A d-ok é a paridade do recesso DECIDIDO: a dupla marcou "vamos
// pausar os encontros" e os oficiais dentro da janela viram devidos — o
// card aparece mesmo na dupla saudável.

import { agirComConfirma, entrarNaDemo, expect, test } from "../helpers";

const D_RISCO = "de000000-0000-4000-8000-000000001539"; // Fernanda × Dandara
const D_ATRASO = "de000000-0000-4000-8000-000000001540"; // João Pedro × Eduardo
const D_OK = "de000000-0000-4000-8000-000000001537"; // Ricardo × Ana
const D_PEND = "de000000-0000-4000-8000-000000001538"; // Carlos × Caio

test.describe("demo — plano pra ficar em dia (REALIZA-397)", () => {
  test("coordenação na d-risco: card completo, recesso pendente e CTA único", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto(`/duplas/${D_RISCO}?aba=agora`);

    const card = page.getByRole("region", { name: "Para ficar em dia" });
    await expect(card).toBeVisible();
    // o planner unificado fecha a d-risco no estado recuperacao: promete
    // a data real sem transformar o caminho de fusão em headline. A
    // matemática exata segue no unitário porque o dataset é evergreen.
    await expect(card.getByText(/Em dia a partir de/)).toBeVisible();
    await expect(card.getByText(/\d+ encontros? pra repor/)).toBeVisible();
    await expect(
      card.getByText(/Este plano foi montado prevendo pausa no recesso/)
    ).toBeVisible();
    // um passo por vez: o próximo fica à vista com a data sugerida e o
    // resto abre sob demanda; o que já passou aparece como falta de registro
    const itens = card.locator("ol li").filter({ visible: true });
    await expect(itens).toHaveCount(1);
    await expect(itens).toContainText("Data sugerida:");
    const outras = card.getByText(/^Ver as outras \d+ datas$/);
    const restantes = Number((await outras.innerText()).match(/\d+/)![0]);
    await outras.click();
    await expect(itens).toHaveCount(restantes + 1);
    await expect(card.getByText("Falta registro")).toBeVisible();
    await expect(card.getByText(/estava marcado para/).first()).toBeVisible();
    // 518: o recesso no caminho aparece no card só leitura — pendente
    // é "a dupla ainda não decidiu"; a decisão mora na superfície e é
    // só da dupla (a coordenação acompanha e cobra, não responde)
    await expect(card.getByText("Recesso no caminho")).toBeVisible();
    await expect(card.getByText("A decisão é da dupla.")).toBeVisible();
    await expect(card.getByText("a dupla ainda não decidiu")).toBeVisible();
    await expect(
      card.getByText(/Falta a dupla decidir o recesso/)
    ).toBeVisible();
    await expect(
      card.getByRole("button", { name: /Vamos (pausar|seguir)/ })
    ).toHaveCount(0);
    // e não sobra card de recesso separado na página (exact: o aviso dos
    // passos empurrados menciona "recesso do programa" como substring)
    await expect(
      page.getByText("Recesso do programa", { exact: true })
    ).toHaveCount(0);
    // o gesto é um só: "Combinar o plano" abre a superfície; o card não
    // vira atalho de agenda solta
    await expect(
      card.getByRole("button", { name: /Agendar|Remarcar/ })
    ).toHaveCount(0);
    await expect(
      card.getByRole("button", { name: "Combinar o plano" })
    ).toBeVisible();
  });

  test("staff abre a superfície mas o recesso lá dentro é só leitura", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto(`/duplas/${D_RISCO}?aba=agora`);

    const card = page.getByRole("region", { name: "Para ficar em dia" });
    // desktop → dialog; a superfície pode demorar a hidratar — repete o
    // gesto até o dialog abrir (mesmo padrão do agendar)
    const dialog = page.getByRole("dialog", { name: "Combinar o plano" });
    await agirComConfirma(
      () => card.getByRole("button", { name: "Combinar o plano" }).click(),
      () => dialog.isVisible()
    );
    await expect(
      dialog.getByText("Quantos encontros por semana")
    ).toBeVisible({ timeout: 15_000 });
    // o input é sr-only — clica o label pai (padrão do login por senha)
    await dialog
      .locator("label", {
        has: page.locator('input[name="ritmo"][value="2"]'),
      })
      .click();
    const avancar = dialog.getByRole("button", { name: "Avançar" });
    await expect(avancar).toBeEnabled({ timeout: 15_000 });
    await avancar.click();

    // staff não responde pelo recesso: a etapa interativa é pulada e a
    // suposição de pausa aparece na revisão, sem radio
    await expect(dialog.getByText(/recesso no caminho/i)).not.toBeVisible();
    for (let i = 0; i < 4; i++) {
      if (
        await dialog
          .getByText(/Este plano foi montado prevendo pausa no recesso/)
          .isVisible()
          .catch(() => false)
      )
        break;
      const avancar2 = dialog.getByRole("button", { name: "Avançar" });
      if (await avancar2.isEnabled().catch(() => false)) await avancar2.click();
      await page.waitForTimeout(350);
    }
    await expect(
      dialog.getByText(/Este plano foi montado prevendo pausa no recesso/)
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      dialog.getByRole("radio", { name: /Vamos (usar|seguir)/ })
    ).toHaveCount(0);
  });

  test("coordenação na d-atraso: devidos renderizam com CTA do combinado", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto(`/duplas/${D_ATRASO}?aba=agora`);

    // 513: 3º e 4º "não aconteceram" e o 5º venceu em limbo. O estado
    // exato depende da semana evergreen; aqui importa a renderização real
    // dos devidos, da pendência e do gesto único de combinar o plano
    const card = page.getByRole("region", { name: "Para ficar em dia" });
    await expect(card).toBeVisible();
    await expect(card.getByText(/\d+ encontros? pra repor/)).toBeVisible();
    await expect(card.locator("ol li").first()).toBeVisible();
    await expect(
      card.getByRole("button", { name: "Combinar o plano" })
    ).toBeVisible();
    await expect(
      card.getByRole("button", { name: /Agendar|Remarcar/ })
    ).toHaveCount(0);
  });

  test("supervisão na d-pend: lê a proposta que aguarda aceite da dupla", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto(`/duplas/${D_PEND}?aba=agora`);

    // A proposta do Paulo existe mesmo quando a semana não exige recuperação.
    const card = page.getByRole("region", { name: "Plano pra ficar em dia", exact: true });
    await expect(card.getByText("Proposto, falta um aceite da dupla", { exact: true })).toBeVisible();
    const respostas = card.getByRole("list", { name: "Respostas da dupla" });
    await expect(respostas.getByRole("listitem")).toHaveText([
      "Carlos ainda não respondeu",
      "Caio ainda não respondeu",
    ]);
    const ler = card.getByRole("link", { name: "Ler o plano" });
    await expect(ler).toBeVisible();
    await expect(ler).toHaveAttribute("href", `/duplas/${D_PEND}/combinado`);
    await expect(
      page.getByRole("button", { name: /Vamos (pausar|seguir)/ })
    ).toHaveCount(0);
  });

  test("mentor na d-ok: recesso decidido vira devido — 'vão pausar' lê autoria", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto(`/duplas/${D_OK}?aba=agora`);

    // paridade demo do tri-estado: a dupla decidiu pausar os encontros, os
    // oficiais dentro da janela viram devidos e há plano até na dupla que
    // estava em dia. Com o plano valendo, os passos moram no card do plano
    // e o "ficar em dia" fica só com o recesso
    await expect(
      page.getByRole("region", { name: "Plano pra ficar em dia", exact: true })
    ).toBeVisible();
    const recesso = page.getByRole("region", { name: "Recesso no caminho" });
    await expect(recesso.getByText("Pausar os encontros")).toBeVisible();
    // a resposta abre com quem decidiu e quando
    await agirComConfirma(
      () => recesso.getByRole("button", { name: "Mudar resposta" }).click(),
      () => recesso.getByText("vão pausar os encontros").isVisible()
    );
    await expect(recesso.getByText(/decidido por .+ em /)).toBeVisible();
    // decidido não é pendência: nada de "falta decisão"
    await expect(page.getByText(/Falta a dupla decidir/)).toHaveCount(0);
    await expect(recesso.getByText("a dupla ainda não decidiu")).toHaveCount(0);
  });
});
