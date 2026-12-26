import { entrarNaDemo, expect, test } from "../helpers";

// WP7 (REALIZA-140) — o hub de materiais em /jovem/materiais, espelhado no
// modo demo (specs demo não escrevem em backend nenhum). REALIZA-194
// (v5c→v6a): a trilha é a estante "Meus instrumentos" — um card-produto
// por instrumento da régua (capa desenhada, uma linha de estado, UM gesto
// por card) + a devolutiva de terceiros; trancados seguem visíveis com a
// data de liberação em texto, sem cadeado. A avaliação de encontro não é
// card: pendente vira banner no topo da seção, em dia vira o acesso
// quieto ao histórico ("Suas avaliações"). Snippets de resposta saíram
// dos cards por desenho: a resposta mora no "Rever resposta".
//
// A fixture da persona mentorado (Ana × Ricardo, dupla d-ok na T1) tem a
// jornada da janela aberta INTEIRA feita: roda inicial, visão, metas e PDM
// respondidos e a avaliação de encontro em dia (4 dos 4 realizados). O que
// sobra são os dois instrumentos futuros — roda formal (abre no enc. 12) e
// 360º (enc. 16) — como cards trancados.
//
// O recorte "a_fazer com token → card inteiro link /f/<token> +
// tag Em andamento (rascunho localStorage)" NÃO existe nessa fixture — a
// jornada da Ana está completa dentro da janela por desenho. A cobertura
// desse estado fica no spec app (jovem.spec.ts), onde o link pendente é
// semeado via service role. Registrado aqui pra não parecer esquecimento.
//
// Segundo bloco: o mesmo WP7 do lado staff — o painel "Progresso da
// jornada" do /materiais da coordenação, no dataset demo variado (dupla
// saudável feita na janela, T2 começando, links pendentes e um expirado
// fora da janela, uma dupla pausada).

const DUPLA_MATHEUS = "de000000-0000-4000-8000-000000001549"; // Ricardo × Matheus

test.describe("demo — Materiais do mentorado", () => {
  test("hero, trilha e estações feitas da Ana", async ({ page }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais");

    // hero slim — título, posição no ciclo e progresso de entregas
    await expect(
      page.getByRole("heading", { name: "Materiais", level: 1 })
    ).toBeVisible();
    // o que é sobre o caminho dela mora junto, recolhido
    await page.getByRole("button", { name: "Minha jornada" }).click();
    // posição corrente lê "você está no N" (REALIZA-498), com a turma na
    // forma narrativa, nunca o cru "T1 · 2026/2027"
    await expect(
      page.getByText(/Turma 1 · você está no encontro 5 de 16/)
    ).toBeVisible();
    await expect(page.getByText(/5 de 7 feitos/)).toBeVisible();
    // REALIZA-528 — a linha "Próxima parada" morreu: a estante logo
    // abaixo já mostra a estação trancada com a mesma data de liberação
    // (a roda formal, que abre no encontro 12 — o teste de trancados
    // cobre). Uma linha de próximo passo só: o "Próximo marco".
    await expect(page.getByText(/Próxima parada:/)).toHaveCount(0);

    // REALIZA-515 — a faixa virou "Próximo marco": SÓ o primeiro marco
    // ainda não ganho aparece. A Ana tem 1º encontro + avaliações + PDM
    // ganhos — eles não repetem aqui, moram na estante do perfil
    const faixa = page.locator(
      'section[aria-labelledby="proximo-marco-titulo"]'
    );
    await expect(
      faixa.getByRole("heading", { name: "Próximo marco" })
    ).toBeVisible();
    await expect(faixa.getByText("Jornada completa")).toBeVisible();
    await expect(
      faixa.getByText("Faltam 12 encontros com seu mentor")
    ).toBeVisible();
    await expect(faixa.getByRole("progressbar")).toHaveCount(1);
    await expect(faixa.getByText("Primeiro encontro")).toHaveCount(0);
    await expect(faixa.getByText(/Avaliou/)).toHaveCount(0);
    await expect(
      faixa.getByRole("link", { name: "Ver conquistas" })
    ).toHaveAttribute("href", "/jovem/perfil#conquistas");
    // e nada inventa "nova rodada" — toda entrega da janela dela é a 1ª
    await expect(page.getByText(/nova rodada/)).toHaveCount(0);
    await expect(page.getByText(/o mentor enviou/)).toHaveCount(0);

    // a estante — os 4 instrumentos de entrega única da janela como
    // cards-produto, todos com a tag "Feito · <data>" na linha de estado
    const trilha = page.locator(
      'section[aria-labelledby="meus-instrumentos-titulo"]'
    );
    await trilha.getByRole("button", { name: /^Feitos/ }).click();
    for (const titulo of [
      "Roda da Vida · leitura inicial",
      "Construindo a sua Visão",
      "Definindo minhas metas",
      "PDM · Plano de Desenvolvimento",
    ]) {
      await expect(
        trilha.getByRole("heading", { name: titulo })
      ).toBeVisible();
    }
    await expect(trilha.getByText(/^Feito · /)).toHaveCount(4);

    // snippets de resposta saíram da estante por desenho: o texto
    // da visão NÃO aparece no card — a resposta vive no "Rever resposta"
    await expect(trilha.getByText("Você escreveu")).toHaveCount(0);
    await expect(
      trilha.getByText(/Em até 3 anos, serei uma profissional formada/)
    ).toHaveCount(0);
    // a recorrente saiu da estante (v6a): sem pendência ela não é card
    // nem banner — vira o acesso quieto ao histórico na linha do título,
    // e cada registro abre o dialog de leitura de sempre
    await expect(
      trilha.getByRole("heading", { name: "Avaliação do encontro" })
    ).toHaveCount(0);
    await trilha
      .getByRole("button", { name: /Suas avaliações/ })
      .click();
    const hist = page.getByRole("dialog");
    await expect(
      hist.getByRole("heading", { name: "Suas avaliações dos encontros" })
    ).toBeVisible();
    await expect(
      hist.getByRole("button", { name: "Ver resposta", exact: true })
    ).toHaveCount(4);
    await page.keyboard.press("Escape");

    // a bandeira terminal, com a data do enc. 16 da turma
    await expect(page.getByText("Celebração da jornada")).toBeVisible();
    await expect(page.getByText(/Encontro 16 · /)).toBeVisible();
  });

  test("rever resposta abre a leitura da resposta enviada", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais");

    // qualquer instrumento feito com resposta+campos é o gatilho — na
    // estante o card feito inteiro é o gesto único (render prop com
    // role=button), sem recibo fechado nem botão separado
    const trilha = page.locator(
      'section[aria-labelledby="meus-instrumentos-titulo"]'
    );
    await trilha.getByRole("button", { name: /^Feitos/ }).click();
    await trilha
      .getByRole("button", { name: /Roda da Vida · leitura inicial/ })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Sua resposta/)).toBeVisible();
    await expect(dialog.getByText(/enviada em /)).toBeVisible();
    // o resultado estruturado da roda mostra os quadrantes/áreas marcados
    await expect(dialog.getByText(/Roda da Vida/).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });

  test("instrumentos trancados ficam visíveis, dessaturados e sem CTA", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais");

    // v6a — os dois instrumentos futuros da Ana são cards trancados na
    // própria estante: nome + sub + a liberação em texto, sem cadeado
    // nem tag "fechado" — a data é a resposta
    const trilha = page.locator(
      'section[aria-labelledby="meus-instrumentos-titulo"]'
    );
    await trilha
      .getByRole("button", { name: /^Abrem mais para a frente/ })
      .click();
    for (const titulo of [
      "Roda da Vida · aplicação formal",
      "Avaliação final",
    ]) {
      const card = trilha.locator("article", { hasText: titulo });
      await expect(card).toBeVisible();
      await expect(card.getByText(/libera no encontro/)).toBeVisible();
    }
    await expect(trilha.getByText(/libera no encontro \d+/)).toHaveCount(2);

    // trancado nunca tem gesto — nem link /f/, nem botão nesses cards
    await expect(trilha.locator('a[href^="/f/"]')).toHaveCount(0);
    const rodaFormal = trilha.locator("article", {
      hasText: "Roda da Vida · aplicação formal",
    });
    await expect(rodaFormal.getByRole("button")).toHaveCount(0);
    await expect(rodaFormal.getByRole("link")).toHaveCount(0);
  });

  test("acervo curto, só com o que é dela", async ({ page }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais#acervo");

    const acervo = page.locator("section#acervo");
    await expect(acervo.getByRole("heading", { name: "Acervo" })).toBeVisible();
    // audiência `todos` + `mentorado` (0139/0167): os links e os guias de
    // instrumento; roteiros e Feedback Construtivo são do mentor
    await expect(
      acervo.getByRole("link", { name: /Formação EaD gratuita/ })
    ).toBeVisible();
    await expect(acervo.getByRole("link", { name: /Roteiro/ })).toHaveCount(0);
    await expect(
      acervo.getByRole("link", { name: /Feedback Construtivo/ })
    ).toHaveCount(0);
    await expect(acervo.getByText("em breve")).toHaveCount(0);
    await expect(acervo.getByText(/Autoavaliação do mentor/)).toHaveCount(0);
    await expect(acervo.getByText("Mais adiante na jornada")).toHaveCount(0);
    // a rota nativa segue a audiência do frontmatter, nem por URL direta
    await page.goto("/jovem/materiais/documento/feedback-construtivo");
    await expect(
      page.getByRole("heading", { name: "Feedback Construtivo", level: 1 })
    ).toHaveCount(0);
  });

  test("ordem: o que fazer, os instrumentos, o acervo", async ({ page }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem/materiais");

    const jornada = page.locator("section#jornada");
    const busca = await page
      .getByRole("searchbox", { name: "Buscar material de apoio" })
      .boundingBox();
    const yJornada = (await jornada.boundingBox())?.y;
    const yAcervo = (await page.locator("section#acervo").boundingBox())?.y;
    if (busca == null || yJornada == null || yAcervo == null) {
      throw new Error("bloco da página sem bounding box");
    }
    expect(busca.y).toBeLessThan(yJornada);
    expect(yJornada).toBeLessThan(yAcervo);
    // sem instrumento aberto, a nota que falta é a mesma que o Início cobra
    await expect(page.getByText(/^Faltam \d+ notas suas$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Avaliar" }).first()).toBeVisible();
    await expect(jornada.locator('a[href^="/f/"]')).toHaveCount(0);
  });
});

test.describe("demo — instrumentos da jornada (staff)", () => {
  test("coordenação: 2 abas, 3 estados por instrumento, atrasados e Lembrar o jovem", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/materiais");

    // REALIZA-209: só Instrumentos e Biblioteca — a coord abre em
    // Instrumentos; a antiga aba Jornada (matriz, 6 estados) saiu
    const abas = page.getByRole("tablist", { name: "Seções de materiais" });
    await expect(abas.getByRole("tab")).toHaveCount(2);
    await expect(
      abas.getByRole("tab", { name: "Instrumentos" })
    ).toHaveAttribute("aria-selected", "true");
    await expect(abas.getByRole("tab", { name: "Biblioteca" })).toBeVisible();
    await expect(page.getByText("Progresso da jornada")).toHaveCount(0);

    const inst = page.locator('section[aria-labelledby="instrumentos-titulo"]');
    await expect(inst.getByText(/jovens com atraso/)).toBeVisible();

    // o mais atrasado chega aberto, com o lembrete na linha de cada jovem
    const primeiro = inst.locator("article").first();
    await expect(primeiro).toContainText(/atrasado/);
    await expect(
      primeiro.locator('a[href$="#instrumentos"]').first()
    ).toHaveAttribute("href", /^\/duplas\/.+#instrumentos$/);
    const lembrar = primeiro.getByRole("button", { name: /^Lembrar / });
    // o lembrete é pro jovem, nunca pro mentor
    await expect(
      primeiro.getByRole("button", { name: /Lembrar (Carlos|João|Ricardo)/ })
    ).toHaveCount(0);
    if (await lembrar.first().isVisible().catch(() => false)) {
      await lembrar.first().click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Lembrar pelo app" })
        .click();
      await expect(
        page.getByText("Modo demo: nada é enviado de verdade.")
      ).toBeVisible();
      await page.keyboard.press("Escape");
    }

    // o lote mora dentro do instrumento aberto
    const roda = inst.locator("article", {
      hasText: "Roda da Vida · leitura inicial",
    });
    await roda.getByRole("button", { name: /Roda da Vida/ }).click();
    await expect(roda.getByText(/responderam|respondeu/)).toBeVisible();
    await expect(
      roda.getByRole("button", { name: /Enviar em lote/ })
    ).toBeVisible();

    // e as respostas na página do instrumento, uma linha por dupla
    const abrir = roda.getByRole("link", { name: /^Abrir / });
    await expect(abrir).toHaveAttribute(
      "href",
      "/materiais/instrumentos/roda_inicial"
    );
    await abrir.click();
    await expect(page).toHaveURL(/\/materiais\/instrumentos\/roda_inicial/);
    await expect(
      page.getByRole("navigation", { name: "Trocar de instrumento" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ficha" }).first()
    ).toBeVisible();
    // quem não respondeu é cobrado ali mesmo
    await expect(
      page.getByRole("button", { name: /^(Lembrar|Lembrada)/ }).first()
    ).toBeVisible();
    await page.goBack();

    // REALIZA-257: o que ainda não abriu fica numa linha só, com a data
    // e o caminho; para a coordenação não há cadeado
    await inst.getByRole("button", { name: /abrem mais para a frente/ }).click();
    const fora = inst.getByRole("link", {
      name: "Abrir Avaliação Geral - 360º · mentorado(a)",
    });
    await expect(fora).toContainText(/abre no encontro 16/);
    await expect(
      inst.getByRole("link", { name: "Formulários" })
    ).toBeVisible();

    // a busca está à vista já na entrada e responde no lugar da aba
    await page
      .getByRole("searchbox", { name: "Buscar material de apoio" })
      .fill("guia do mentor");
    await expect(page.getByRole("link", { name: /Guia do Mentor DPP/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Plataforma de mentoria/ })).toHaveCount(0);
  });

  // REALIZA-194 — fronteira de papel: o supervisor lê a régua escopada
  // (e a data de liberação dos trancados, que é leitura do programa) sem
  // herdar ação nenhuma da coord — Lembrar nas duplas dele segue, que é
  // a ação do auxiliar decidida no plano.
  test("supervisor vê a régua escopada sem emitir nem ler respostas", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/materiais");

    // o supervisor também abre em Instrumentos, com o Lembrar direto pro
    // jovem nas duplas dele
    const instrumentos = page.locator(
      'section[aria-labelledby="instrumentos-titulo"]'
    );
    await expect(
      instrumentos
        .getByRole("button", { name: /^(Lembrar|Lembrada)/ })
        .first()
    ).toBeVisible();
    // emitir é só da coordenação
    await expect(
      instrumentos.getByRole("button", { name: /Enviar em lote/ })
    ).toHaveCount(0);
    // o que ainda não abriu: só a data e o caminho de leitura
    await instrumentos
      .getByRole("button", { name: /mais para a frente/ })
      .click();
    await expect(
      instrumentos.getByRole("link", {
        name: "Abrir Avaliação Geral - 360º · mentorado(a)",
      })
    ).toContainText(/libera no encontro 16/);
    // o rodapé "Intakes… → Formulários" é coord-only
    await expect(
      instrumentos.getByRole("link", { name: "Formulários" })
    ).toHaveCount(0);
  });

  // REALIZA-194 — o mentor lê catálogo + deep link, não espelho da ficha:
  // os cards linkam pra seção de instrumentos da ficha de cada dupla dele.
  // Com as abas (Jornada/Instrumentos/Biblioteca) o "acervo primeiro" do
  // v5c virou a aba PADRÃO dele: sem painel staff, /materiais abre na
  // Biblioteca — o conteúdo útil é o primeiro eixo, o catálogo é a aba
  // ao lado.
  test("mentor vê acervo primeiro, catálogo com links pra ficha depois", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/materiais");

    // a aba padrão do mentor é a Biblioteca, com o encontro do jovem
    const abas = page.getByRole("tablist", { name: "Seções de materiais" });
    await expect(
      abas.getByRole("tab", { name: "Biblioteca" })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("region", { name: "Resumo da biblioteca" })
    ).toBeVisible();

    // o catálogo mora na aba "Instrumentos": estado de cada jovem, sem
    // seletor no meio, e sem as ações de coordenação
    await page.goto("/materiais?aba=instrumentos");
    const instrumentos = page.locator(
      'section[aria-labelledby="instrumentos-titulo"]'
    );
    await expect(instrumentos).toBeVisible();
    await expect(instrumentos.getByText(/jovens com atraso/)).toHaveCount(0);
    await expect(
      instrumentos.getByRole("button", { name: /Enviar em lote/ })
    ).toHaveCount(0);
    await expect(instrumentos.getByText("Matheus ainda não").first()).toBeVisible();
    await expect(
      instrumentos.getByRole("link", { name: "Abrir a ficha de Matheus" }).first()
    ).toHaveAttribute(
      "href",
      `/duplas/${DUPLA_MATHEUS}?aba=instrumentos#instrumentos`
    );
  });
});
