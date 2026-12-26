import type { Page } from "@playwright/test";
import { entrarNaDemo, expect, test } from "../helpers";

// 016 + 024 + REALIZA-529 — conquistas no perfil do jovem: nível por tempo
// de programa, grupos fechados (um aberto por vez), famílias com tiers e as
// que ainda vêm em silhueta e sem cadeado; as faixas abrem no nível. Spec 042: a
// conquista nova espera o toque num cartão e comemora em tela cheia. Os selos são cenas isométricas em canvas
// (src/lib/selos); o jovem escolhe até 3 pra mostrar ao lado da foto, sem
// caixa em volta. Toda peça abre o detalhe.
//
// Fixture da persona mentorado (Bia, dupla DPP com o Ricardo): a dupla
// começou uma semana antes do 1º encontro e o 5º cai nesta semana — entre
// 34 e 40 dias de programa com 4 encontros realizados, em qualquer dia em
// que o spec rode. Isso a põe em Constância, com a Veterania pedindo mais
// 4 encontros e os dias que faltam pros 90. Instrumentos da janela
// aberta todos feitos; roda formal e 360º ainda vêm. Nas famílias: 4
// encontros seguidos ganham o tier 1 da presença ("Não faltou") e a ficha
// completa ganha "Cara do lugar"; avaliações (5 de 15), horas (5h de 7h),
// submetas (2 de 3) e combinados (2 de 5) ficam como futuras com
// progresso — e o termo dela segue pendente.

const FAIXAS = ["Início", "Constância", "Veterania", "Jornada completa"];

test.describe("demo — conquistas do jovem", () => {
  test.beforeEach(async ({ page }) => {
    await entrarNaDemo(page, "mentorado");
  });

  /** O grupo de conquistas, já aberto. Um por vez: os outros fecham. */
  async function abrirGrupo(page: Page, nome: string) {
    const card = page.locator("section#conquistas");
    const gatilho = card.getByRole("button", { name: new RegExp(`^${nome}`) });
    if ((await gatilho.getAttribute("aria-expanded")) !== "true")
      await gatilho.click();
    return card
      .getByRole("list", { name: "Grupos de conquistas" })
      .locator(":scope > li")
      .filter({ has: page.getByRole("button", { name: new RegExp(`^${nome}`) }) });
  }

  test("nível: Constância, régua das 4 faixas e o que falta em contagem", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const card = page.locator("section#conquistas");
    await expect(
      card.getByRole("button", { name: "Seu nível Constância" })
    ).toBeVisible();
    await expect(
      card.getByRole("progressbar", { name: "Encontros: 4 de 8" })
    ).toBeVisible();
    await expect(
      card.getByText(/^Faltam 4 encontros e \d+ dias para Veterania$/)
    ).toBeVisible();

    await card.getByRole("button", { name: "Seu nível Constância" }).click();
    const faixas = card
      .getByRole("list", { name: "Faixas de nível" })
      .getByRole("listitem");
    await expect(faixas).toHaveCount(4);
    for (const [i, titulo] of FAIXAS.entries())
      await expect(faixas.nth(i)).toContainText(titulo);
    // estado sempre em texto, nunca só pela cor
    await expect(faixas.nth(0)).toContainText("Alcançada");
    await expect(faixas.nth(1)).toContainText("Seu nível");
    await expect(faixas.nth(2)).toContainText("Próxima");
    await expect(faixas.nth(3)).toContainText("Ainda por vir");

    await faixas.nth(2).getByRole("button").click();
    await expect(
      page
        .getByRole("dialog")
        .getByText("3 meses de programa e 8 encontros com seu mentor")
    ).toBeVisible();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("progressbar", { name: /^Tempo de programa: \d+ de 90 dias$/ })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await faixas.nth(3).getByRole("button").click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("heading", { name: "Jornada completa" })
    ).toBeVisible();
    await expect(dialog.getByText("Ainda por vir")).toBeVisible();
    await expect(
      dialog.getByText("Completar os 16 encontros com seu mentor")
    ).toBeVisible();
  });

  test("grupos fechados com contagem, próxima na linha e um aberto por vez", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const card = page.locator("section#conquistas");
    const grupos = card
      .getByRole("list", { name: "Grupos de conquistas" })
      .locator(":scope > li");
    await expect(grupos).toHaveCount(4);
    for (const g of await grupos.all()) {
      const gatilho = g.getByRole("button").first();
      await expect(gatilho).toHaveAttribute("aria-expanded", "false");
      await expect(gatilho).toContainText(/\d+ de \d+/);
      expect((await gatilho.boundingBox())!.height).toBeGreaterThanOrEqual(52);
    }
    await expect(
      card.getByRole("button", { name: /^Encontros.*Faltam 4 encontros para Metade do caminho/ })
    ).toBeVisible();
    await expect(card.getByRole("list", { name: "Faixas de nível" })).toBeHidden();

    const encontros = await abrirGrupo(page, "Encontros");
    const estante = encontros.getByRole("list", { name: "Estante" });
    await expect(estante.getByText("Primeiro encontro")).toBeVisible();
    await expect(estante.getByText("Metade do caminho")).toHaveCount(0);
    const futuras = encontros.getByRole("list", { name: "Ainda por vir" });
    await expect(futuras.getByText("Metade do caminho")).toBeVisible();
    await expect(futuras.getByText("Reta final")).toBeVisible();

    await abrirGrupo(page, "Avaliações");
    await expect(estante).toHaveCount(0);
    await expect(card.getByText(/cadeado|bloquead/i)).toHaveCount(0);

    // conquistas vêm antes dos dados pessoais
    const dados = page.getByRole("heading", { name: "Seus dados" });
    expect((await card.boundingBox())!.y).toBeLessThan(
      (await dados.boundingBox())!.y
    );
  });

  test("grupo abre e fecha pelo teclado", async ({ page }) => {
    await page.goto("/jovem/perfil");
    const gatilho = page
      .locator("section#conquistas")
      .getByRole("button", { name: /^Plano e metas/ });
    await gatilho.focus();
    await page.keyboard.press("Enter");
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Space");
    await expect(gatilho).toHaveAttribute("aria-expanded", "false");
  });

  test("selos são canvas locais: ganho em cor, futuro apagado e parado", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const card = await abrirGrupo(page, "Encontros");
    const estante = card.getByRole("list", { name: "Estante" });
    const futuras = card.getByRole("list", { name: "Ainda por vir" });

    // nenhum <img> externo: o desenho nasce no canvas, sem CDN
    await expect(card.locator("img")).toHaveCount(0);
    expect(await estante.locator("canvas").count()).toBeGreaterThan(2);
    await expect(futuras.locator("canvas").first()).toHaveClass(/grayscale/);
    await expect(estante.locator("canvas").first()).not.toHaveClass(/grayscale/);

    // o canvas pintou de verdade (não ficou em branco); a estante já vem
    // aberta do server, então a pintura espera a hidratação
    await expect
      .poll(() =>
        estante.locator("canvas").first().evaluate((c: HTMLCanvasElement) => {
          const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
          for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
          return false;
        })
      )
      .toBe(true);
  });

  test("detalhe da peça: data, critério e estado; futura sem data", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const card = await abrirGrupo(page, "Encontros");

    await card.getByRole("button", { name: /^Primeiro encontro/ }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Primeiro encontro" })).toBeVisible();
    await expect(dialog.getByText(/^Conquistada em \d{2} de /)).toBeVisible();
    await expect(dialog.getByText("Ter o 1º encontro com seu mentor")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await card.getByRole("button", { name: /^Metade do caminho/ }).click();
    dialog = page.getByRole("dialog");
    await expect(dialog.getByText("A próxima da sua jornada")).toBeVisible();
    await expect(dialog.getByText("Chegar a 8 encontros com seu mentor")).toBeVisible();
    await expect(dialog.getByText("Faltam 4 encontros com seu mentor")).toBeVisible();
    await expect(
      dialog.getByRole("progressbar", { name: "Progresso: 4 de 8" })
    ).toBeVisible();
    await expect(dialog.getByText(/Conquistada/)).toHaveCount(0);
  });

  test("leitor de tela ouve nome, estado e data, não o desenho", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const card = await abrirGrupo(page, "Encontros");
    await expect(
      card.getByRole("button", { name: /^Primeiro encontro Conquistada em \d{2} de / })
    ).toBeVisible();
    await expect(
      card.getByRole("button", { name: /^Metade do caminho Ainda por vir\. Faltam 4/ })
    ).toBeVisible();
    // o desenho é decorativo e fica fora da árvore de acessibilidade
    for (const oculto of await card.locator("canvas").evaluateAll((els) =>
      els.map((e) => e.getAttribute("aria-hidden"))
    ))
      expect(oculto).toBe("true");
  });

  test("selos do perfil: sem caixa, até 3, um por vez abre o detalhe", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const grupo = page.locator("header").getByRole("group", { name: "Selos do perfil" });
    // padrão da casa: a faixa atual e as 2 conquistas mais recentes
    const selos = grupo.locator("button[aria-label$='Abrir detalhe']");
    await expect(selos).toHaveCount(3);
    await expect(selos.first()).toHaveAttribute("aria-label", /^Constância\./);
    // minimalista: nenhuma borda nem fundo em volta da peça
    const estilo = await selos.first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.borderTopWidth, cs.backgroundColor, cs.boxShadow];
    });
    expect(estilo).toEqual(["0px", "rgba(0, 0, 0, 0)", "none"]);

    await selos.first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Constância" })).toBeVisible();
    await expect(dialog.getByText(/^Seu nível desde \d{2} de /)).toBeVisible();
    await expect(
      dialog.getByText("1 mês de programa e 4 encontros com seu mentor")
    ).toBeVisible();
  });

  test("escolher até 3: limite, ordem, persistência no reload e sugestão da casa", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    await page.getByRole("button", { name: "Escolher os selos do perfil" }).click();
    const dialog = page.getByRole("dialog", { name: "Selos do perfil" });
    const opcoes = dialog.getByRole("list", { name: "Selos que você já tem" });
    await expect(dialog.getByText("3 de 3. Solte um para trocar.")).toBeVisible();

    // solta os 3 e escolhe em outra ordem
    const marcadas = opcoes.getByRole("button", { pressed: true });
    while ((await marcadas.count()) > 0) await marcadas.first().click();
    await expect(dialog.getByText("0 de 3 escolhidos")).toBeVisible();
    await opcoes.getByRole("button", { name: /^Construindo a sua Visão/ }).click();
    await opcoes.getByRole("button", { name: /^Constância/ }).click();
    await opcoes.getByRole("button", { name: /^Primeiro encontro/ }).click();
    // com 3 marcadas as outras travam
    const quarta = opcoes.getByRole("button", { name: /^Início/ });
    await expect(quarta).toHaveAttribute("aria-disabled", "true");
    await quarta.click({ force: true });
    await expect(quarta).toHaveAttribute("aria-pressed", "false");
    await expect(opcoes.getByRole("button", { pressed: true })).toHaveCount(3);

    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toHaveCount(0);

    const selos = page
      .locator("header")
      .getByRole("group", { name: "Selos do perfil" })
      .locator("button[aria-label$='Abrir detalhe']");
    const nomes = () =>
      selos.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    await expect.poll(nomes).toEqual([
      "Construindo a sua Visão. Abrir detalhe",
      "Constância. Abrir detalhe",
      "Primeiro encontro. Abrir detalhe",
    ]);
    // persiste: vem do cookie, sem piscar no reload
    await page.goto("/jovem/perfil");
    await expect.poll(nomes).toEqual([
      "Construindo a sua Visão. Abrir detalhe",
      "Constância. Abrir detalhe",
      "Primeiro encontro. Abrir detalhe",
    ]);

    // volta à sugestão da casa
    await page.getByRole("button", { name: "Escolher os selos do perfil" }).click();
    await page.getByRole("button", { name: "Usar sugestão" }).click();
    await expect.poll(async () => (await nomes())[0]).toBe("Constância. Abrir detalhe");
  });

  test("escolha vazia é respeitada: perfil sem selos, só o lápis", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    await page.getByRole("button", { name: "Escolher os selos do perfil" }).click();
    const dialog = page.getByRole("dialog", { name: "Selos do perfil" });
    const marcadas = dialog
      .getByRole("list", { name: "Selos que você já tem" })
      .getByRole("button", { pressed: true });
    while ((await marcadas.count()) > 0) await marcadas.first().click();
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.locator("header").locator("button[aria-label$='Abrir detalhe']")
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Escolher os selos do perfil" })
    ).toBeVisible();
  });

  test("mobile 390: header alinhado e a página sem rolagem lateral", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/jovem/perfil");
    const selos = page
      .locator("header")
      .getByRole("group", { name: "Selos do perfil" });
    await expect(selos).toBeVisible();
    const caixa = (await selos.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(sobra).toBe(0);
    // visual: o header do perfil em reduced-motion fica no quadro de repouso
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(400);
    await page.locator("header").last().screenshot({
      path: "test-results/selos-header-390.png",
    });
  });

  test("conquista nova: espera o toque, comemora, continua e não volta", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const cartao = page.getByRole("button", { name: /^Conquista nova/ });
    await expect(cartao).toBeVisible();
    // na demo nada abre sozinho
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await cartao.click();
    const dialog = page.getByRole("dialog", { name: "Constância" });
    await expect(dialog.getByText("Subiu de nível")).toBeVisible();
    const continuar = dialog.getByRole("button", { name: "Continuar" });
    await expect(continuar).toBeFocused();
    await expect(dialog.locator("[data-fase='6']")).toBeVisible();
    await expect(
      dialog.getByRole("progressbar", { name: /Até Veterania: encontros: 4 de 8/ })
    ).toBeVisible();
    await continuar.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(cartao).toHaveCount(0);

    await page.reload();
    await expect(page.locator("section#conquistas")).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(cartao).toHaveCount(0);
  });

  test("tocar pula para o fim, Esc fecha e Mostrar no perfil não falha calado", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    await page.getByRole("button", { name: /^Conquista nova/ }).click();
    const dialog = page.getByRole("dialog", { name: "Constância" });
    await dialog.getByText("Subiu de nível").click({ force: true });
    await expect(dialog.locator("[data-fase='6']")).toBeVisible();
    // Constância já está na vitrine da sugestão: o botão grava a escolha
    await dialog.getByRole("button", { name: "Mostrar no perfil" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Está no seu perfil.");
    // salvar o selo não pode derrubar a própria comemoração
    await page.waitForTimeout(2000);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Ver de novo toca a mesma comemoração por cima do detalhe", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/jovem/perfil");
    const grupo = await abrirGrupo(page, "Encontros");
    await grupo.getByRole("button", { name: /^Não faltou/ }).click();
    await page.getByRole("button", { name: "Ver de novo" }).click();
    const festa = page.getByRole("dialog", { name: "Não faltou" }).last();
    // sem movimento: a peça já chega acesa, com o botão
    await expect(festa.locator("[data-fase='6']")).toBeVisible();
    await festa.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("button", { name: "Ver de novo" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("famílias com tiers: maior degrau na estante, escada no detalhe", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    // tiers ganhos da Bia: presença 1 (4 seguidos) e perfil (ficha cheia)
    const participacao = await abrirGrupo(page, "Participação");
    await expect(participacao.getByText("Cara do lugar")).toBeVisible();
    const encontros = await abrirGrupo(page, "Encontros");
    const estante = encontros.getByRole("list", { name: "Estante" });
    await expect(estante.getByText("Não faltou")).toBeVisible();

    // o detalhe mostra a escada inteira: ganho carimbado, próximo com a
    // linha honesta e o topo só com o critério
    await estante.getByRole("button", { name: /^Não faltou/ }).click();
    const dialog = page.getByRole("dialog");
    const escada = dialog.getByRole("list", { name: "Degraus da conquista" });
    await expect(escada.getByRole("listitem")).toHaveCount(3);
    await expect(escada.getByText("Não faltou")).toBeVisible();
    await expect(escada.getByText("Presença limpa")).toBeVisible();
    await expect(escada.getByText("Ciclo inteiro")).toBeVisible();
    await expect(escada.getByText(/^Conquistado em \d{2} de /)).toBeVisible();
    await expect(
      escada.getByText("Faltam 4 encontros seguidos sem faltar")
    ).toBeVisible();
    await expect(
      escada.getByText("Realizar 16 encontros seguidos sem faltar")
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // o próximo degrau de família já ganha não vira silhueta: o progresso
    // honesto mora no detalhe da peça ganha
    const avaliacoes = await abrirGrupo(page, "Avaliações");
    await expect(avaliacoes.getByRole("button", { name: /^Voz constante/ })).toHaveCount(0);
    await avaliacoes.getByRole("button", { name: /^Voz treinada/ }).click();
    const d2 = page.getByRole("dialog");
    await expect(
      d2.getByText("Faltam 10 avaliações enviadas", { exact: true })
    ).toBeVisible();
    await expect(
      d2.getByRole("progressbar", { name: "Progresso para o próximo degrau: 5 de 15" })
    ).toBeVisible();
    await expect(d2.getByRole("list", { name: "Degraus da conquista" })).toBeVisible();
  });

  test("movimento: o selo do detalhe repinta em loop e reduced-motion congela", async ({
    page,
  }) => {
    await page.goto("/jovem/perfil");
    const selo = page
      .locator("header")
      .locator("button[aria-label^='Constância']");
    await selo.click();
    const canvas = page.getByRole("dialog").locator("canvas").first();
    const hash = () =>
      canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL().length + ":" + c.toDataURL().slice(-80));
    const amostras = new Set<string>();
    for (let i = 0; i < 8; i++) {
      amostras.add(await hash());
      await page.waitForTimeout(180);
    }
    // a cena anda (salto e brilhos) — pelo menos dois quadros distintos
    expect(amostras.size).toBeGreaterThan(1);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await selo.click();
    const parado = page.getByRole("dialog").locator("canvas").first();
    const h = () => parado.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    // o canvas só pinta depois do efeito de montagem; deixa o primeiro
    // frame de repouso aparecer antes de comparar
    await page.waitForTimeout(250);
    const a = await h();
    await page.waitForTimeout(700);
    expect(await h()).toBe(a);
  });

  test("tocar na linha do WhatsApp abre a edição com o foco no campo", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/jovem/perfil");
    const linha = page.getByRole("button", { name: /^WhatsApp \(11\)/ });
    await linha.click();
    const folha = page.getByRole("dialog", { name: "WhatsApp" });
    const campo = folha.getByRole("textbox", { name: "Seu WhatsApp" });
    await expect(campo).toBeFocused();
    await expect(campo).toHaveAttribute("inputmode", "tel");
    expect((await campo.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await expect(folha.getByRole("button", { name: "Salvar" })).toBeInViewport();

    // na demonstração nada é gravado: o aviso aparece e a folha continua
    await folha.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByText(/modo demonstração/i).last()
    ).toBeVisible();
    await expect(folha).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(linha).toBeFocused();
  });

  test("Completar abre o primeiro dado que falta", async ({ page }) => {
    await page.goto("/jovem/perfil");
    await expect(page.getByText("Faltam 2 dados")).toBeVisible();
    await page.getByRole("button", { name: "Completar" }).click();
    const folha = page.getByRole("dialog", { name: "Endereço" });
    await expect(folha.locator('[name="cep"]')).toBeFocused();
    await expect(
      folha.getByRole("button", { name: "Salvar e continuar" })
    ).toBeVisible();
  });

  test("a página cabe em cerca de duas telas e a rede abre no toque", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/jovem/perfil");
    await expect(page.locator("section#conquistas")).toBeVisible();
    const altura = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(altura).toBeLessThanOrEqual(844 * 2.3);
    const rede = page.getByRole("button", { name: /^Sua rede/ });
    await expect(page.getByText("Conhecer especialistas")).toBeHidden();
    await rede.click();
    await expect(page.getByRole("link", { name: /Conhecer especialistas/ })).toBeVisible();
  });
});
