import { agirComConfirma, entrarNaDemo, expect, test } from "../helpers";

// REALIZA-386 + REALIZA-394 no modo demo — a ponte doc↔instrumento nos dois
// sentidos e o material de apoio completo por encontro.
//
// 394: a linha do encontro deixa de ser só o que o catálogo amarrou no nº —
// herda o kit do guia oficial (roteiro + docs dos instrumentos em jogo + as
// técnicas que o evento nomeia), com dedup por slug doc: (a linha real do
// catálogo sempre vence a sintetizada). O catálogo real é o do seed: o
// 5º encontro tem só o roteiro amarrado; PDM e Feedback Construtivo eram
// transversais/ausentes e chegam pela derivação.
//
// 386: o doc nativo carrega ?dupla=<id> — "Ler o guia" na linha do
// instrumento e "Abrir instrumento" no documento voltam pra mesma ficha.
// Doc navega na mesma aba; arquivo/url externa segue em aba nova.
// Read-only — seguro em qualquer ambiente.

const DUPLA_OK = "de000000-0000-4000-8000-000000001537"; // Ricardo × Ana (T1)

test.describe("demo — material de apoio por encontro (REALIZA-394)", () => {
  test("o encontro herda roteiro + docs do guia, cada linha no destino dela", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto(`/duplas/${DUPLA_OK}?aba=encontros`);

    // 5º encontro ("Acompanhamento das primeiras submetas"): o catálogo só
    // amarra o roteiro; o guia nomeia PDM + Feedback Construtivo
    const linha = page.locator("div.bg-card", {
      hasText: "Acompanhamento das primeiras submetas",
    });
    const gatilho = linha.getByRole("button", {
      name: /Material de apoio \(\d+\)/,
    });
    await expect(gatilho).toHaveText("Material de apoio (3)");
    await gatilho.click();

    const popover = page.getByRole("dialog");
    await expect(popover).toBeVisible();
    const esperado: [RegExp, string][] = [
      [/Roteiro Semana 5/, "/materiais/documento/roteiro-encontro-05"],
      [/PDM: Plano de Desenvolvimento do Mentorado/, "/materiais/documento/instrumento-pdm"],
      [/Feedback Construtivo/, "/materiais/documento/feedback-construtivo"],
    ];
    await expect(popover.getByRole("listitem")).toHaveCount(esperado.length);
    for (const [nome, base] of esperado) {
      const link = popover.getByRole("link", { name: nome });
      // a ficha pode acrescentar o encontro depois da dupla
      await expect(link).toHaveAttribute(
        "href",
        new RegExp(`^${base}\\?dupla=${DUPLA_OK}(&|$)`)
      );
      // doc nativo navega na mesma aba — o ?dupla= faz a ponte de volta
      await expect(link).not.toHaveAttribute("target", "_blank");
    }

    // o doc abre a página nativa (não a rota de arquivo) e a ponte volta
    // pra ficha que veio no ?dupla=
    await popover
      .getByRole("link", { name: /PDM: Plano de Desenvolvimento/ })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/materiais/documento/instrumento-pdm\\?dupla=${DUPLA_OK}(&|$)`)
    );
    await expect(
      page.getByRole("heading", {
        name: "PDM: Plano de Desenvolvimento do Mentorado",
        level: 1,
      })
    ).toBeVisible();
    const abrir = page.getByRole("link", { name: "Abrir instrumento" });
    await expect(abrir).toHaveAttribute(
      "href",
      `/duplas/${DUPLA_OK}?aba=instrumentos#instrumentos`
    );
    await abrir.click();
    await expect(page).toHaveURL(
      `/duplas/${DUPLA_OK}?aba=instrumentos#instrumentos`
    );
  });
});

test.describe("demo — ponte instrumento ↔ documento (REALIZA-386)", () => {
  test("ficha: 'Ler o guia' por linha de instrumento, doc volta pra ficha", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto(`/duplas/${DUPLA_OK}?aba=instrumentos`);

    const sec = page.locator("section", { hasText: "Instrumentos da jornada" });
    // os 5 da régua da dupla — inclusive o não-semeado. Com a hierarquia
    // da 022 (1 ação primária por estado + ⋯ pras secundárias) o guia
    // mora no menu de cada linha: um trigger "Mais opções de …" por li
    await expect(
      sec.getByRole("button", { name: /^Mais opções de / })
    ).toHaveCount(5);

    const pdm = sec.locator("li", {
      hasText: "Plano de Desenvolvimento do Mentorado",
    });
    const acoes = pdm.getByRole("button", {
      name: "Mais opções de Plano de Desenvolvimento do Mentorado",
    });
    const guia = page.getByRole("menuitem", { name: "Ler o guia" });
    await agirComConfirma(() => acoes.click(), () => guia.isVisible());
    await expect(guia).toHaveAttribute(
      "href",
      `/materiais/documento/instrumento-pdm?dupla=${DUPLA_OK}`
    );
    await guia.click();
    await expect(page).toHaveURL(
      `/materiais/documento/instrumento-pdm?dupla=${DUPLA_OK}`
    );

    // a ponte do doc nomeia o instrumento e devolve a ficha, aba certa —
    // o card é o pai do "Abrir instrumento" (o h1 e o corpo do doc
    // repetem o nome — assert dentro do card, não na página)
    const ponte = page
      .getByRole("link", { name: "Abrir instrumento" })
      .locator("..");
    await expect(ponte).toContainText("PDM");
    await expect(ponte).toContainText("instrumento ao vivo");
    await page.getByRole("link", { name: "Abrir instrumento" }).click();
    await expect(page).toHaveURL(
      `/duplas/${DUPLA_OK}?aba=instrumentos#instrumentos`
    );
  });

  test("doc sem contexto aponta o instrumento; a régua mostra a síntese e o guia", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    // biblioteca/bibliografia direta: sem ?dupla a ponte cai no deep-link
    // do instrumento (REALIZA-414), não mais na aba toda
    await page.goto("/materiais/documento/instrumento-roda-da-vida");
    const ver = page.getByRole("link", { name: "Abrir instrumento" });
    await expect(ver).toHaveAttribute(
      "href",
      "/materiais/instrumentos/roda_inicial"
    );

    // a página do instrumento no painel mostra a síntese do guia nativo
    // ("O que é" + jornada) e linka o doc completo (REALIZA-414)
    await page.goto("/materiais/instrumentos/visao");
    const sintese = page.locator("section[aria-label='Sobre o instrumento']");
    await expect(sintese).toBeVisible();
    // recolhida: quem abre a página procura quem respondeu
    await sintese.getByRole("button", { name: "Sobre o instrumento" }).click();
    await expect(sintese.getByRole("heading", { name: "O que é" })).toBeVisible();
    await expect(
      sintese.getByRole("heading", { name: "Quando na jornada" })
    ).toBeVisible();
    await expect(
      sintese.getByRole("link", { name: "Ler o guia completo" })
    ).toHaveAttribute(
      "href",
      "/materiais/documento/instrumento-construindo-visao"
    );
    // o CTA do guia é único e proeminente na sinopse (010) — nada de um
    // segundo "Ler o guia" solto no cabeçalho da página
    await expect(
      page.getByRole("link", { name: "Ler o guia", exact: true })
    ).toHaveCount(0);
    // instrumento sem doc nativo (avaliação recorrente) não ganha o link
    await page.goto("/materiais/instrumentos/avaliacao_encontro");
    await expect(
      page.getByRole("link", { name: "Ler o guia", exact: true })
    ).toHaveCount(0);
  });

  test("biblioteca: selo 'instrumento oficial' só nos docs com instrumento ao vivo", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/materiais?aba=biblioteca");

    // a busca alcança o acervo inteiro, sem abrir grupo nem número
    const busca = page.getByRole("searchbox", {
      name: "Buscar material de apoio",
    });
    await busca.fill("Roda da Vida");
    const roda = page.getByRole("link", {
      name: /Roda da Vida \(instrumento\)/,
    });
    await expect(roda.getByText("instrumento oficial")).toBeVisible();
    // roteiros e técnicas não têm instrumento ao vivo — sem selo
    await busca.fill("Roteiro Semana 5");
    const roteiro = page.getByRole("link", { name: /Roteiro Semana 5/ });
    await expect(roteiro.getByText("instrumento oficial")).toHaveCount(0);
    await expect(roteiro).toBeVisible();
    await busca.fill("Feedback Construtivo");
    const feedback = page.getByRole("link", { name: /Feedback Construtivo/ });
    await expect(feedback.getByText("instrumento oficial")).toHaveCount(0);
  });
});

test.describe("demo — jornada do mentorado (REALIZA-386)", () => {
  test("'Ler o guia' nas estações e o doc devolve a estante", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais");

    const trilha = page.locator(
      'section[aria-labelledby="meus-instrumentos-titulo"]'
    );
    // as 5 estações com instrumento de sistema da dupla (as duas rodas
    // apontam o mesmo doc); avaliação recorrente e 360º não têm guia
    await trilha.getByRole("button", { name: /^Feitos/ }).click();
    await trilha.getByRole("button", { name: /^Abrem mais para a frente/ }).click();
    const guias = trilha.getByRole("link", { name: "Ler o guia" });
    await expect(guias).toHaveCount(5);
    await expect(
      trilha.getByRole("link", {
        name: "Ler o guia",
      }).first()
    ).toHaveAttribute(
      "href",
      "/jovem/materiais/documento/instrumento-roda-da-vida"
    );

    // o doc serve o jovem (audiência mentorado) e a ponte devolve a estante
    await trilha
      .getByRole("link", { name: "Ler o guia" })
      .first()
      .click();
    await expect(page).toHaveURL(
      "/jovem/materiais/documento/instrumento-roda-da-vida"
    );
    const voltar = page.getByRole("link", { name: "Ver meus instrumentos" });
    await expect(voltar).toHaveAttribute("href", "/jovem/materiais#jornada");
    await voltar.click();
    await expect(page).toHaveURL("/jovem/materiais#jornada");

    // doc de staff segue fechado pro jovem — o gate é honesto, não link morto
    await page.goto("/jovem/materiais/documento/roteiro-encontro-05");
    await expect(
      page.getByText(/não encontrada|not found/i).first()
    ).toBeVisible();
  });
});
