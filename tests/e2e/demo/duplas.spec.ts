import { entrarNaDemo, expect, test } from "../helpers";

// REALIZA-197 — visão geral de duplas, agora no desenho da rodada
// out/2026: resumo único SaudePrograma ("Situação das duplas" — o mesmo
// da agenda e da home) + chips de filtro com contador (o clique filtra —
// herda o papel que os segmentos da barra tinham), a régua de cálculo no
// popover "Como calculamos" e a linha canônica DuplaLinha (situação +
// apoio, nomes que não truncam, motivo em até 2 linhas, encontros n/total
// com o traço do esperado, nota "Nº enc.", UMA ação contextual + ⋯ +
// Ver ficha). WhatsApp sempre visível: "Lembrar" onde há pendência
// apontável (nudge notificação+wa.me, cap 48h), "Chamar" direto nas demais.
// Read-only — seguro em qualquer deploy, produção inclusa.

// a linha canônica é um div.@container dentro do corpo @4xl:divide-y —
// espelha o ".divide-y > div" do desenho anterior (filhos diretos do
// corpo dividido; a massa saudável do <details> não entra)
const LINHAS_COORD =
  'section[aria-label="Lista de duplas"] [class*="@4xl:divide-y"] > div';
const LINHAS_SUP =
  'section[aria-label="Duplas supervisionadas"] [class*="@4xl:divide-y"] > div';
const RESUMO = 'section[aria-label="Situação das duplas"]';

test.describe("demo — /duplas (REALIZA-197 · v6a)", () => {
  test("coordenação: linhas densas com WA em toda dupla, segmentos e resumo", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");

    await expect(
      page.getByRole("heading", { name: "Duplas", level: 1 })
    ).toBeVisible();

    // o resumo único: SaudePrograma (mesmos números da agenda e da home).
    // A barra segmentada leva o texto agregado no aria-label; a legenda
    // repete os números como texto. Apoio é pill à parte, nunca fatia.
    const resumo = page.locator(RESUMO);
    await expect(resumo).toBeVisible();
    await expect(
      resumo.getByRole("heading", { name: "Situação das duplas" })
    ).toBeVisible();
    await expect(
      resumo.getByRole("img", {
        name: /\d+ em andamento: \d+ em risco, \d+ em atenção, \d+ em dia\. \d+ pausadas?, \d+ concluídas?, \d+ encerradas?\. \d+ com apoio aberto\./,
      })
    ).toBeVisible();
    const legenda = resumo.getByRole("listitem");
    await expect(legenda).toHaveCount(6);
    await expect(legenda.nth(0)).toContainText("em risco");
    await expect(legenda.nth(1)).toContainText("em atenção");
    await expect(legenda.nth(2)).toContainText("em dia");
    await expect(legenda.nth(3)).toContainText(/pausadas?/);
    await expect(legenda.nth(4)).toContainText(/concluídas?/);
    // "encerradas" é um balde só — desistência e fechamento formal somam
    // na mesma fatia (REALIZA-377); a linha distingue pelo desfecho
    await expect(legenda.nth(5)).toContainText(/encerradas?/);
    await expect(resumo.getByText(/com apoio aberto/)).toBeVisible();
    // a definição da régua não fica na tela — mora no popover "Como
    // calculamos" (convenção: a interface não explica a si mesma)
    await resumo
      .getByRole("button", { name: "Como calculamos" })
      .click();
    await expect(
      page.getByText(/2 ou mais encontros atrasados/)
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // chips de situação com contador — clicar filtra a lista (o gesto que
    // os segmentos da barra faziam antes); "Todas" vem pressionada
    const chips = page.getByRole("group", { name: "Filtrar por situação" });
    await expect(
      chips.getByRole("button", { name: /Todas \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      chips.getByRole("button", { name: /Em risco \d+/ })
    ).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Atenção \d+/ })
    ).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Em andamento \d+/ })
    ).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Pausadas \d+/ })
    ).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Concluídas \d+/ })
    ).toBeVisible();
    // desistente não tem chip próprio — entra no balde "Encerradas"
    // (REALIZA-377): o chip único cobre desistência + fechamento formal
    await expect(
      chips.getByRole("button", { name: /Desistentes/ })
    ).toHaveCount(0);
    await expect(
      chips.getByRole("button", { name: /Encerradas \d+/ })
    ).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Apoio \d+/ })
    ).toBeVisible();
    // a posição das turmas vive nos chips de turma, com contador também
    await expect(
      page.getByRole("button", { name: /Turma 1 \d+/ })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Turma 2 \d+/ })
    ).toBeVisible();

    const linhas = page.locator(LINHAS_COORD);
    const n = await linhas.count();
    expect(n).toBeGreaterThan(3);

    // o chip filtra de verdade: "Em risco N" reduz a lista às N duplas em
    // risco do recorte (o dataset pode ganhar novas duplas em risco; o
    // número do chip é a fonte da verdade, não um 1 fixo)
    const chipRisco = chips.getByRole("button", { name: /Em risco \d+/ });
    const riscoN = Number((await chipRisco.innerText()).match(/\d+/)?.[0]);
    await chipRisco.click();
    await expect(page.locator(LINHAS_COORD)).toHaveCount(riscoN);
    await expect(
      page
        .locator(LINHAS_COORD)
        .filter({ hasText: "Fernanda" })
        .filter({ hasText: "Dandara" })
    ).toHaveCount(1);
    await chips.getByRole("button", { name: /Todas \d+/ }).click();
    await expect(linhas).toHaveCount(n);

    // altura de linha: nada de card alto nem linha espremida demais. A
    // régua é a MEDIANA — nomes longos e a 2ª pill "Apoio" quebram pra
    // mais alto e ainda são densos; a banda absoluta pega regressão pra
    // card-alto (o desenho atual mede ~97-133px; 150 pega o salto pra
    // card empilhado sem depender da composição do fixture).
    const alturas: number[] = [];
    for (let i = 0; i < n; i++) {
      const box = await linhas.nth(i).boundingBox();
      if (!box) throw new Error("linha sem bounding box");
      alturas.push(box.height);
    }
    alturas.sort((a, b) => a - b);
    const mediana = alturas[Math.floor(alturas.length / 2)];
    for (const h of alturas) {
      expect(h).toBeGreaterThanOrEqual(44);
      expect(h).toBeLessThanOrEqual(150);
    }
    expect(mediana).toBeLessThanOrEqual(135);

    for (let i = 0; i < n; i++) {
      const linha = linhas.nth(i);
      // WhatsApp sempre visível (decisão travada, REALIZA-255): UM botão
      // por linha — abre o preview do texto com Lembrar-app + wa.me dentro
      // (o split [ação|▾] e o menu saíram; a escolha do canal é do dialog)
      await expect(
        linha.getByRole("button", { name: /ver a mensagem antes de enviar/ })
      ).toHaveCount(1);
      // exatamente um "Ver ficha" por linha — nunca duplicado
      await expect(
        linha.getByRole("link", { name: /Ver ficha/ })
      ).toHaveCount(1);
      // progresso em segmentos, aria na régua única: "N de M encontros
      // feitos" (DPP) ou "N de M sessões feitas" (esp) — REALIZA-498
      await expect(
        linha.locator(
          '[role="img"][aria-label*="encontros feitos"], [role="img"][aria-label*="sessões feitas"]'
        )
      ).toHaveCount(1);
    }

    // o botão muda com o estado: "Lembrar" nas ativas com pendência,
    // "Chamar" (contato livre) nas fora da régua. O "Lembrada dd/mm" do
    // cap de 48h mora no dialog da dupla bloqueada (abaixo).
    await expect(
      page.locator(LINHAS_COORD).getByText(/^Lembrar/).first()
    ).toBeVisible();
    await expect(
      page.locator(LINHAS_COORD).getByText(/^Chamar/).first()
    ).toBeVisible();

    // o "Chamar" abre o preview — o wa.me com `t=nudge` está no "Abrir
    // WhatsApp" lá dentro: o cap de 48h cobre o contato manual também.
    // O rótulo cobre DOIS estados (ele diz a intenção, não a presença de
    // pendência): contato livre de dupla em dia, sem nudge → sem lembrete
    // in-app; e a resposta ao pedido de apoio do jovem, que TEM nudge
    // (destino mentorado) e mostra o Lembrar in-app no preview. Aqui
    // interessa o contato livre.
    const linhaChamar = page
      .locator(LINHAS_COORD)
      .filter({ has: page.getByRole("button", { name: /Chamar .+ ver a mensagem/ }) })
      .filter({ hasText: "Sem pendências" })
      .first();
    await linhaChamar
      .getByRole("button", { name: /Chamar .+ ver a mensagem/ })
      .click();
    const dlgChamar = page.getByRole("dialog");
    await expect(
      dlgChamar.getByRole("link", { name: "Abrir WhatsApp" })
    ).toHaveAttribute("href", /t=nudge/);
    // sem pendência apontável não há lembrete in-app no preview
    await expect(
      dlgChamar.getByRole("button", { name: /Lembrar pelo app/ })
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    // o cap de 48h: a dupla em risco (Fernanda × Dandara) recebeu nudge
    // ~20h atrás — o botão dela abre o preview com "Lembrada dd/mm"
    // desabilitado em vez do "Lembrar pelo app". O filtro ancora no mentor
    // porque "Dandara" também aparece como mentorada em outra dupla do
    // dataset (a da Helena)
    const linhaBloqueada = page
      .locator(LINHAS_COORD)
      .filter({ hasText: "Fernanda" });
    await linhaBloqueada
      .getByRole("button", { name: /ver a mensagem antes de enviar/ })
      .click();
    const dlgBloq = page.getByRole("dialog");
    await expect(
      dlgBloq.getByRole("button", { name: /Lembrada \d{2}\/\d{2}/ })
    ).toBeDisabled();
    // o cap cobre o wa.me também: "Abrir WhatsApp" vira botão
    // desabilitado com a data, nunca a página de bloqueio do redirect
    await expect(
      dlgBloq.getByRole("link", { name: "Abrir WhatsApp" })
    ).toHaveCount(0);
    await expect(
      dlgBloq.getByRole("button", { name: /Destrava \d{2}\/\d{2}/ })
    ).toBeDisabled();
    await page.keyboard.press("Escape");

    // fora da régua nunca tem Lembrar: pausada e concluída só têm "Chamar"
    // — nem "Lembrar" nem "Lembrada" — e a pill repete o rótulo do status
    // ("Pausada"), nunca um "em dia" que mentisse
    const pausada = page.locator(LINHAS_COORD).filter({ hasText: "Pausada" });
    await expect(pausada).toHaveCount(1);
    await expect(pausada.getByText(/^Lembra/)).toHaveCount(0);
    await expect(
      pausada.getByRole("button", { name: /Chamar .+ ver a mensagem/ })
    ).toHaveCount(1);
    // exact: a pill de situação é exatamente "Pausada" e o motivo diz a
    // jornada congelada — não há "Em dia" escondido na linha
    await expect(
      pausada.getByText("Pausada", { exact: true })
    ).toBeVisible();
    await expect(
      pausada.getByText(/Jornada congelada, sem cobrança/)
    ).toBeVisible();
    await expect(
      pausada.getByText("Em dia", { exact: true })
    ).toHaveCount(0);
    const concluidas = page
      .locator(LINHAS_COORD)
      .filter({ hasText: "Concluída" });
    const nConcluidas = await concluidas.count();
    expect(nConcluidas).toBeGreaterThan(0);
    for (let i = 0; i < nConcluidas; i++) {
      await expect(concluidas.nth(i).getByText(/^Lembra/)).toHaveCount(0);
    }

    // o motivo vai em até 2 linhas com o texto íntegro no title — a
    // linha nunca quebra a altura da tabela (a ficha tem o detalhe).
    // Dupla em dia sem motivo mostra "Sem pendências" e não leva title;
    // quantas linhas em dia caem entre as 6 primeiras depende do dia da
    // semana (seg de madrugada o enc. vigente ainda não venceu).
    for (let i = 0; i < Math.min(n, 6); i++) {
      const linha = linhas.nth(i);
      const comMotivo = linha.locator("p.line-clamp-2[title]");
      if (await linha.getByText("Sem pendências", { exact: true }).count()) {
        await expect(comMotivo).toHaveCount(0);
        continue;
      }
      await expect(comMotivo).toHaveCount(1);
      expect((await comMotivo.getAttribute("title"))?.length).toBeGreaterThan(0);
    }

    // a massa saudável colapsa num <details> quando passa de 5 — aberto,
    // LinhaMini ainda mais baixa e MANTÉM o WhatsApp da dupla (contato em
    // 1 toque mesmo colapsada)
    const massa = page.locator("summary", {
      hasText: "Mostrar as outras",
    });
    if ((await massa.count()) > 0) {
      await massa.first().click();
      const minis = page.locator(
        'section[aria-label="Lista de duplas"] details > div > div'
      );
      const m = await minis.count();
      expect(m).toBeGreaterThan(0);
      for (let i = 0; i < m; i++) {
        const box = await minis.nth(i).boundingBox();
        if (!box) throw new Error("mini-linha sem bounding box");
        expect(box.height).toBeLessThanOrEqual(52);
        await expect(
          minis.nth(i).getByRole("link", { name: /Ver ficha/ })
        ).toHaveCount(1);
        await expect(
          minis
            .nth(i)
            .getByRole("button", { name: /ver a mensagem antes de enviar/ })
        ).toHaveCount(1);
      }
    }

    // o botão da linha abre o preview com o texto que sai nas duas saídas
    // (wa.me e notificação) + a ação de copiar — a linha inteira
    // compartilha o mesmo texto
    await linhas
      .first()
      .getByRole("button", { name: /ver a mensagem antes de enviar/ })
      .click();
    const dlg = page.getByRole("dialog");
    const corpo = dlg.locator("p.whitespace-pre-wrap");
    await expect(corpo).toBeVisible();
    expect((await corpo.textContent())?.trim().length).toBeGreaterThan(0);
    await expect(
      dlg.getByRole("button", { name: "Copiar texto" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
  });

  // REALIZA-240/241 — o card inteiro é um link esticado (uma âncora por
  // linha, nome da dupla no rótulo) e a régua de silêncio dos filtros:
  // chip com 0 resultado não renderiza e supervisão/mentor moram no
  // painel "Filtros", não na barra.
  test("coordenação: card inteiro abre a ficha; critério vazio some e secundários vão pro painel", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");

    // 240 — nenhum chip de situação com contador zero: o dataset cobre
    // todas as fatias, então se a régua falhar um "… 0" aparece
    const chips = page.getByRole("group", { name: "Filtrar por situação" });
    await expect(chips.getByRole("button", { name: / 0$/ })).toHaveCount(0);

    // 241 — uma âncora por linha com o nome da dupla; clicar no corpo do
    // card (fora dos controles) abre a ficha via o link esticado
    const linha = page.locator(LINHAS_COORD).first();
    const ficha = linha.getByRole("link", {
      name: /Ver ficha da dupla de /,
    });
    await expect(ficha).toHaveCount(1);
    const href = await ficha.getAttribute("href");
    expect(href).toMatch(/^\/duplas\//);
    await linha.click({ position: { x: 120, y: 40 } });
    await page.waitForURL(new RegExp(href!.replace(/\//g, "\\/") + "$"));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goBack();
    await page.waitForURL(/\/duplas$/);

    // 240 — supervisão e mentor saíram da barra: o gatilho "Filtros" abre
    // o dialog com os dois critérios e aplica de uma vez (o contador do
    // gatilho reflete os ativos)
    // filtro de supervisão removido (feature de supervisão extinta) —
    // testa apenas o filtro por mentor
    await page.getByRole("button", { name: "Filtros" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByText("Mentor", { exact: true })).toBeVisible();
    await dlg.getByRole("button", { name: /Aplicar/ }).click();
  });

  test("coordenação mobile: cards p-3/gap-2, ações no topo, toques ≥44px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");

    const cards = page.locator(LINHAS_COORD);
    // o goto resolve no load do shell (loading.tsx) — a lista chega no
    // stream RSC logo depois; sem esse wait o count abaixo corria contra
    // o streaming e lia 0 sob carga de workers
    await expect(cards.first()).toBeVisible();
    const n = await cards.count();
    expect(n).toBeGreaterThan(3);

    // o div interno da linha é quem recebe o padding e a gap (o root é
    // só o @container)
    const primeiro = cards.first().locator(":scope > div");
    await expect(primeiro).toHaveCSS("padding-left", "12px");
    await expect(primeiro).toHaveCSS("row-gap", "8px");

    // nada de overflow horizontal a 390px
    const scrollW = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    expect(scrollW).toBeLessThanOrEqual(390);

    // a página ainda assenta quando a lista aparece (entrada escalonada,
    // stagger até ~530ms) — o boundingBox já leu 43.99px contra o piso
    // de 44 numa medição no meio do gesto; espera terminar antes de medir
    await page.waitForTimeout(600);

    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      // exatamente um "Ver ficha" por card — nunca duplicado topo+rodapé
      await expect(
        card.getByRole("link", { name: /Ver ficha/ })
      ).toHaveCount(1);

      // as ações moram na célula order-2 (topo à direita, ao lado das
      // pílulas): um botão verde por card que abre o preview da mensagem,
      // 44px; o "Ver ficha" visual dela é decorativo — a âncora real é o
      // link esticado que cobre o card inteiro (REALIZA-241)
      const celulaAcoes = card.locator(":scope > div > div.order-2");
      const wa = celulaAcoes.getByRole("button", {
        name: /: ver a mensagem antes de enviar$/,
      });
      await expect(wa).toHaveCount(1);
      const waBox = await wa.boundingBox();
      expect(waBox?.width).toBeGreaterThanOrEqual(44);
      expect(waBox?.height).toBeGreaterThanOrEqual(44);
      await expect(
        celulaAcoes.getByRole("link", { name: /Ver ficha/ })
      ).toHaveCount(0);
      const ficha = card.getByRole("link", { name: /Ver ficha/ });
      await expect(ficha).toHaveCount(1);
      const fichaBox = await ficha.boundingBox();
      expect(fichaBox?.height).toBeGreaterThanOrEqual(44);
    }

    // o botão verde abre o preview da mensagem — "Abrir WhatsApp" (âncora
    // pro wa.me) e "Copiar texto" são o contrato do dialog
    const wa = cards
      .first()
      .locator(":scope > div > div.order-2")
      .getByRole("button", { name: /: ver a mensagem antes de enviar$/ });
    await wa.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // o 1º card é o do Caio (pedido de apoio do jovem — "Chamar" o
    // mentorado, nunca cobrar o mentor). Apoio aberto é pendência
    // apontável: o preview traz os dois canais, o lembrete in-app e o
    // wa.me com o mesmo texto
    await expect(
      dialog.getByRole("heading", { name: /Chamar Caio|Mensagem pra Caio/ })
    ).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: "Abrir WhatsApp" })
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Copiar texto" })
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Lembrar pelo app" })
    ).toBeVisible();
  });

  test("supervisor: mesmo padrão denso, WA no escopo e ⋮ de supervisão", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/duplas");

    await expect(
      page.getByRole("heading", { name: "Duplas que você supervisiona" })
    ).toBeVisible();
    await expect(page.getByText(/agrupadas por turma/)).toBeVisible();

    // o mesmo SaudePrograma da coordenação — informativo (o auxiliar não
    // tem chips de filtro; a régua segue no "Como calculamos")
    const resumo = page.locator(RESUMO);
    await expect(resumo).toBeVisible();
    await expect(
      resumo.getByRole("img", { name: /\d+ em andamento:/ })
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Filtrar por situação" })
    ).toHaveCount(0);

    // sub-headers de turma sobrevivem ao template de linha — trazem o
    // próximo encontro oficial da turma ("encontro 5 terça-feira…")
    const subs = page.locator(
      'section[aria-label="Duplas supervisionadas"] div.bg-muted'
    );
    expect(await subs.count()).toBeGreaterThan(0);
    expect(
      await subs.filter({ hasText: /encontro \d+/ }).count()
    ).toBeGreaterThan(0);

    const linhas = page.locator(LINHAS_SUP);
    const n = await linhas.count();
    expect(n).toBeGreaterThan(1);
    for (let i = 0; i < n; i++) {
      const linha = linhas.nth(i);
      const box = await linha.boundingBox();
      if (!box) throw new Error("linha sem bounding box");
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeLessThanOrEqual(150);
      // WhatsApp por linha supervisionada + um único "Ver ficha" — uma
      // entrada por card: o botão abre o preview da mensagem
      await expect(
        linha.getByRole("button", { name: /ver a mensagem antes de enviar/ })
      ).toHaveCount(1);
      await expect(
        linha.getByRole("link", { name: /Ver ficha/ })
      ).toHaveCount(1);
    }

    // o Lembrar chega às supervisionadas com pendência (a RPC autoriza o
    // supervisor da dupla) — o Matheus tem registro pendente + limbo na T2
    await expect(
      page
        .locator(LINHAS_SUP)
        .getByText(/^Lembrar/)
        .first()
    ).toBeVisible();
    // a supervisionada em dia recebe o "Chamar" direto
    await expect(
      page
        .locator(LINHAS_SUP)
        .getByText(/^Chamar/)
        .first()
    ).toBeVisible();

    // pedido de apoio do JOVEM: a linha do Caio troca a ponta inteira —
    // "Chamar" o mentorado (pode ser sobre o próprio mentor), nunca um
    // "Lembrar" cobrando o mentor
    const linhaCaio = page.locator(LINHAS_SUP).filter({ hasText: "Caio" });
    await expect(
      linhaCaio.getByRole("button", {
        name: /^Chamar Caio: ver a mensagem antes de enviar$/,
      })
    ).toBeVisible();

    // concluída supervisionada: sem "Lembrar" (fora da régua) e o mentor
    // fora do escopo de contato (a view só expõe ativa/pausada) — a linha
    // da Helena cai no estado "sem WhatsApp cadastrado"
    const linhaHelena = page
      .locator(LINHAS_SUP)
      .filter({ hasText: "Helena" });
    await expect(linhaHelena.getByText(/^Lembra/)).toHaveCount(0);
    await expect(
      linhaHelena.locator('[title*="sem WhatsApp cadastrado"]')
    ).toHaveCount(1);
    // o preview abre mesmo sem número — o WhatsApp fica desabilitado no
    // rodapé do dialog com o motivo no próprio rótulo
    await linhaHelena
      .getByRole("button", { name: /ver a mensagem antes de enviar/ })
      .click();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("button", { name: "Sem WhatsApp cadastrado" })
    ).toBeDisabled();
    await page.keyboard.press("Escape");

    // (supervisão removida — sem ⋮ de ações secundárias nesta view)
  });

  test("coordenação: ?recorte= pousa com a fatia ativa — chip + lista", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");

    const chips = page.getByRole("group", { name: "Filtrar por situação" });
    const linhas = page.locator(LINHAS_COORD);
    // o número do chip é a promessa da régua — a contagem de linhas é
    // conferida contra ele, não contra um número chumbado do fixture
    const nDoChip = async (nome: RegExp) => {
      const txt =
        (await chips.getByRole("button", { name: nome }).textContent()) ?? "";
      return Number(txt.match(/(\d+)/)?.[1] ?? -1);
    };

    // ?recorte=risco — a dupla em risco do fixture é a única linha
    await page.goto("/duplas?recorte=risco");
    await expect(
      chips.getByRole("button", { name: /Em risco \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(linhas).toHaveCount(await nDoChip(/Em risco \d+/));
    await expect(linhas.first()).toContainText("Dandara");

    // ?recorte=atencao — outra fatia, mesmo contrato
    await page.goto("/duplas?recorte=atencao");
    await expect(
      chips.getByRole("button", { name: /Atenção \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(linhas).toHaveCount(await nDoChip(/Atenção \d+/));

    // ?recorte=apoio — sobreposição: toda linha do recorte traz a pill
    // "Apoio pedido" (a dupla segue na situação dela e está no apoio).
    // a pill carrega a origem do pedido no sr-only ("Apoio pedido, <origem>"),
    // então o match é substring, nunca exact
    await page.goto("/duplas?recorte=apoio");
    await expect(
      chips.getByRole("button", { name: /Apoio \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    const nApoio = await nDoChip(/Apoio \d+/);
    await expect(linhas).toHaveCount(nApoio);
    for (let i = 0; i < nApoio; i++)
      await expect(linhas.nth(i).getByText("Apoio pedido")).toBeVisible();

    // deep link antigo: ?recorte=desistente (época do chip próprio)
    // aterrissa no chip "Encerradas" — o balde que cobre desistência
    // + fechamento formal (REALIZA-377)
    await page.goto("/duplas?recorte=desistente");
    await expect(
      chips.getByRole("button", { name: /Encerradas \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(linhas).toHaveCount(await nDoChip(/Encerradas \d+/));
    // a linha continua distinguindo o desfecho: a desistente do fixture
    // (Carlos × Laura) lê "Desistente" e a remanejada lê "Encerrada"
    await expect(
      linhas
        .filter({ hasText: "Laura" })
        .getByText("Desistente", { exact: true })
    ).toBeVisible();
    await expect(
      linhas
        .filter({ hasText: "Eduardo" })
        .getByText("Encerrada", { exact: true })
    ).toBeVisible();

    // recorte desconhecido não vira chip fantasma — cai em "Todas"
    await page.goto("/duplas?recorte=bogus");
    await expect(
      chips.getByRole("button", { name: /Todas \d+/ })
    ).toHaveAttribute("aria-pressed", "true");

    // na própria /duplas a fatia do resumo é botão, não link — ativa o
    // chip equivalente sem recarregar a página
    await page
      .locator(RESUMO)
      .getByRole("button", { name: /em risco/ })
      .click();
    await expect(
      chips.getByRole("button", { name: /Em risco \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    // a troca de recorte remonta as linhas com a entrada escalonada —
    // re-key no container e o animate-enter re-roda (convenção de filtro).
    // LINHAS_* mira o wrapper @container; a classe mora no filho da linha
    await expect(
      linhas.first().locator(":scope > .animate-enter")
    ).toHaveCount(1);
  });

  test("supervisor: ?recorte= abre a linha de chips só enquanto há recorte", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");

    // o default segue sem linha de filtro (desenho enxuto do auxiliar)
    await page.goto("/duplas");
    await expect(
      page.getByRole("group", { name: "Filtrar por situação" })
    ).toHaveCount(0);

    // com ?recorte= a fatia chega ativa e os chips aparecem pra devolver
    // o controle — o apoio supervisionado do fixture é o do Caio (1)
    await page.goto("/duplas?recorte=apoio");
    const chips = page.getByRole("group", { name: "Filtrar por situação" });
    await expect(chips).toBeVisible();
    await expect(
      chips.getByRole("button", { name: /Apoio \d+/ })
    ).toHaveAttribute("aria-pressed", "true");
    const linhas = page.locator(LINHAS_SUP);
    await expect(linhas).toHaveCount(1);
    await expect(linhas.first()).toContainText("Caio");

    // "Todas" desfaz o recorte — a linha de chips volta a sumir
    await chips.getByRole("button", { name: /Todas \d+/ }).click();
    await expect(
      page.getByRole("group", { name: "Filtrar por situação" })
    ).toHaveCount(0);
    expect(await linhas.count()).toBeGreaterThan(1);
  });

  test("mentor: card inteiro abre a dupla, registrar direto no card, sem footer", async ({
    page,
  }) => {
    // Ricardo é híbrido — a seção "Minhas duplas" é a régua DPP dele
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/duplas");

    await expect(
      page.getByRole("heading", { name: "Minhas duplas" })
    ).toBeVisible();

    const cards = page
      .locator("article")
      .filter({ has: page.getByRole("link", { name: /^Abrir dupla com / }) });
    await expect(cards.first()).toBeVisible();
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    let comRegistro = 0;
    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      // card inteiro abre a ficha: um stretched link por card — a
      // faixa-footer morreu de vez na v6a (nem quando há par de ações)
      await expect(
        card.getByRole("link", { name: /^Abrir dupla com / })
      ).toHaveCount(1);
      await expect(card.locator("div.border-dashed")).toHaveCount(0);

      // havendo pendência de registro, a ação mora no card, uma só, e
      // leva ao encontro certo
      const registrar = card.getByRole("link", {
        name: /^Registrar \d+º encontro$/,
      });
      const q = await registrar.count();
      expect(q).toBeLessThanOrEqual(1);
      if (q) {
        comRegistro++;
        await expect(registrar).toHaveAttribute("href", /#registrar-/);
      }
    }
    // Ricardo × Matheus tem registro pendente na massa demo
    expect(comRegistro).toBeGreaterThan(0);
  });

  test("especialista: 'Abrir trilha' no header, sem footer no card", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_especialista");
    await page.goto("/duplas");

    await expect(
      page.getByRole("heading", { name: "Minhas trilhas" })
    ).toBeVisible();

    const cards = page
      .locator("article")
      .filter({ has: page.getByRole("link", { name: "Abrir trilha" }) });
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      await expect(
        card.locator("header").getByRole("link", { name: "Abrir trilha" })
      ).toHaveCount(1);
      await expect(card.locator("div.border-dashed")).toHaveCount(0);
    }
  });

  // REALIZA-390/405/445 — as colunas ordenáveis (Situação/Dupla/Encontros/
  // Nota) ciclam asc → desc → default, uma ativa por vez, persistidas em
  // ?ordem= (<col> / <col>-desc). A asserção de ordem compara o lockup
  // inteiro ("Mentor e Mentorado") na mesma collation pt-BR do
  // porNomeDupla.
  test("coordenação: coluna Dupla cicla prioridade → A a Z → Z a A", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");
    const linhas = page.locator(LINHAS_COORD);
    const nomesDuplas = async () =>
      (await linhas.locator("p.text-sm.font-semibold").allInnerTexts()).map(
        (t) => t.replace(/\s+/g, " ").trim()
      );
    const cmp = (a: string, b: string) =>
      a.localeCompare(b, "pt-BR", { sensitivity: "base" });
    // a lista chega por stream — espera a primeira linha pintar antes de
    // medir (allInnerTexts não tem retry e a máquina de CI pode estar lenta)
    await expect(linhas.first()).toBeVisible();
    const padrao = await nomesDuplas();
    expect(padrao.length).toBeGreaterThan(3);

    // o header clicável da coluna — o nome acessível anuncia a ordenação
    // corrente (aria-sort não vale em <button>), e a legenda
    // "por prioridade/A a Z" repete o gesto no mobile
    const btnOrdem = page.getByRole("button", {
      name: /^Ordenar por nome da dupla/,
    });
    await expect(btnOrdem).toBeVisible();

    await btnOrdem.click();
    await expect(btnOrdem).toHaveAttribute("aria-label", /de A a Z/);
    await expect(page).toHaveURL(/[?&]ordem=nome(&|$)/);
    await expect(linhas.first()).toBeVisible();
    const az = await nomesDuplas();
    expect(az).toEqual([...az].sort(cmp));
    // a massa saudável não colapsa em ordem alfabética — todas as duplas
    // do recorte estão na lista chapa
    expect(az.length).toBeGreaterThanOrEqual(padrao.length);

    await btnOrdem.click();
    await expect(btnOrdem).toHaveAttribute("aria-label", /de Z a A/);
    await expect(page).toHaveURL(/[?&]ordem=nome-desc/);
    await expect(linhas.first()).toBeVisible();
    expect(await nomesDuplas()).toEqual([...az].reverse());

    // terceiro clique devolve o radar — o param sai da URL e a ordem de
    // prioridade (com a massa colapsada, se havia) volta intacta
    await btnOrdem.click();
    await expect(page).not.toHaveURL(/[?&]ordem=/);
    await expect(linhas.first()).toBeVisible();
    expect(await nomesDuplas()).toEqual(padrao);
  });

  // REALIZA-405 — Encontros e Nota seguem o mesmo ciclo: asc → desc →
  // default, e uma coluna ativa substitui a outra no header e no param.
  test("coordenação: Encontros e Nota ciclam e alternam a coluna ativa", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");
    const linhas = page.locator(LINHAS_COORD);
    await expect(linhas.first()).toBeVisible();

    // a contagem de passos feitos de cada linha, lida do aria-label dos
    // quadrados ("N de M encontros feitos" / "N de M sessões feitas…")
    const encontrosFeitos = async () =>
      (
        await linhas
          .locator(
            "[aria-label*='encontros feitos'], [aria-label*='sessões feitas']"
          )
          .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))
      ).map((s) => {
        const m = /(\d+) de \d+/.exec(s ?? "");
        return m ? Number(m[1]) : -1;
      });

    const btnEnc = page.getByRole("button", {
      name: /^Ordenar por quantidade de encontros/,
    });
    const btnNota = page.getByRole("button", {
      name: /^Ordenar por nota do mentor/,
    });
    const btnNome = page.getByRole("button", {
      name: /^Ordenar por nome da dupla/,
    });

    // Encontros asc → as contagens sobem (ou empatam) na leitura
    await btnEnc.click();
    await expect(page).toHaveURL(/[?&]ordem=encontros(&|$)/);
    await expect(btnEnc).toHaveAttribute("aria-label", /menos encontros/);
    await expect(linhas.first()).toBeVisible();
    const asc = await encontrosFeitos();
    expect(asc).toEqual([...asc].sort((a, b) => a - b));

    // Encontros desc — mesmas contagens na ordem inversa
    await btnEnc.click();
    await expect(page).toHaveURL(/[?&]ordem=encontros-desc/);
    await expect(btnEnc).toHaveAttribute("aria-label", /mais encontros/);
    expect(await encontrosFeitos()).toEqual([...asc].reverse());

    // Nota substitui Encontros como coluna ativa — uma por vez
    await btnNota.click();
    await expect(page).toHaveURL(/[?&]ordem=nota(&|$)/);
    await expect(btnNota).toHaveAttribute("aria-label", /menor nota/);
    await expect(btnEnc).toHaveAttribute("aria-label", /por prioridade/);

    // ciclo da Nota: desc e volta ao radar
    await btnNota.click();
    await expect(page).toHaveURL(/[?&]ordem=nota-desc/);
    await btnNota.click();
    await expect(page).not.toHaveURL(/[?&]ordem=/);

    // Nome continua ciclando igual — a interação entre colunas não
    // quebrou o gesto original
    await btnNome.click();
    await expect(page).toHaveURL(/[?&]ordem=nome(&|$)/);
    await btnNome.click();
    await expect(page).toHaveURL(/[?&]ordem=nome-desc/);
    await btnNome.click();
    await expect(page).not.toHaveURL(/[?&]ordem=/);
  });

  // REALIZA-445 — a coluna "Situação" entra no mesmo ciclo das outras:
  // asc segue a leitura do radar (apoio → risco → atenção → em dia, fora
  // da régua no fim), desc é "em dia primeiro" com a mesma âncora de fim,
  // e o estado persiste em ?ordem=situacao / situacao-desc.
  test("coordenação: coluna Situação ordena pelo radar e persiste em ?ordem=", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/duplas");
    const linhas = page.locator(LINHAS_COORD);
    await expect(linhas.first()).toBeVisible();

    // pill de situação = 1º span da célula order-1; a 2ª (quando existe)
    // é o "Apoio pedido" — eixo próprio que toma a frente da fila
    const pesos = async () =>
      Promise.all(
        (await linhas.all()).map(async (l) => {
          const spans = l.locator("div.order-1 > span");
          const rotulo = (await spans.first().innerText()).trim();
          const apoio =
            (await spans.count()) > 1 &&
            (await spans.nth(1).innerText()).includes("Apoio pedido");
          if (apoio) return 0;
          return (
            {
              "Em risco": 1,
              "Atenção": 2,
              "Em dia": 3,
            } as Record<string, number>
          )[rotulo] ?? 9;
        })
      );

    const btn = page.getByRole("button", {
      name: /^Ordenar por situação/,
    });
    await expect(btn).toBeVisible();

    // asc = a fila do radar: apoio primeiro (o do Caio no fixture),
    // risco → atenção → em dia; fora da régua no fim
    await btn.click();
    await expect(page).toHaveURL(/[?&]ordem=situacao(&|$)/);
    await expect(btn).toHaveAttribute("aria-label", /mais graves primeiro/);
    await expect(linhas.first()).toBeVisible();
    const asc = await pesos();
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(asc[0]).toBe(0);
    expect(asc[asc.length - 1]).toBe(9);

    // desc = "em dia primeiro" — fora da régua continua no fim
    await btn.click();
    await expect(page).toHaveURL(/[?&]ordem=situacao-desc/);
    await expect(btn).toHaveAttribute("aria-label", /em dia primeiro/);
    await expect(linhas.first()).toBeVisible();
    const desc = await pesos();
    expect(desc).toEqual(
      [...desc.filter((p) => p !== 9)]
        .sort((a, b) => b - a)
        .concat(desc.filter((p) => p === 9))
    );
    expect(desc[desc.length - 1]).toBe(9);

    // 3º clique devolve o radar e o param sai da URL
    await btn.click();
    await expect(page).not.toHaveURL(/[?&]ordem=/);

    // o param persiste na URL: reload com ?ordem=situacao aterrissa na
    // mesma ordenação asc. toPass cobre a remontagem do stream — entre o
    // primeiro paint e a hidratação a lista troca de nó uma vez
    await page.goto("/duplas?ordem=situacao");
    await expect(async () => {
      expect(await pesos()).toEqual(asc);
    }).toPass();
  });

  test("supervisor: coluna Situação também ordena pelo radar", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/duplas");

    // a ordenação vale dentro de cada grupo de turma — cada container
    // divide-y é um grupo; o peso da pill é o da visão de coordenação
    const grupos = page.locator(
      'section[aria-label="Duplas supervisionadas"] [class*="@4xl:divide-y"]'
    );
    const pesosDe = async (grupo: ReturnType<typeof grupos.nth>) =>
      Promise.all(
        (await grupo.locator(":scope > div").all()).map(async (l) => {
          const spans = l.locator("div.order-1 > span");
          const rotulo = (await spans.first().innerText()).trim();
          const apoio =
            (await spans.count()) > 1 &&
            (await spans.nth(1).innerText()).includes("Apoio pedido");
          if (apoio) return 0;
          return (
            {
              "Em risco": 1,
              "Atenção": 2,
              "Em dia": 3,
            } as Record<string, number>
          )[rotulo] ?? 9;
        })
      );

    await expect(grupos.first()).toBeVisible();
    const btn = page.getByRole("button", {
      name: /^Ordenar por situação/,
    });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page).toHaveURL(/[?&]ordem=situacao(&|$)/);
    await expect(btn).toHaveAttribute("aria-label", /mais graves primeiro/);
    const nG = await grupos.count();
    expect(nG).toBeGreaterThan(0);
    for (let gi = 0; gi < nG; gi++) {
      const p = await pesosDe(grupos.nth(gi));
      expect(p).toEqual([...p].sort((a, b) => a - b));
    }
    await btn.click();
    await expect(page).toHaveURL(/[?&]ordem=situacao-desc/);
    await btn.click();
    await expect(page).not.toHaveURL(/[?&]ordem=/);
  });
});
