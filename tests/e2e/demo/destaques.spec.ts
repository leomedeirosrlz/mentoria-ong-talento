import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { entrarNaDemo, expect, test } from "../helpers";

// evidências relativas ao repo (test-results é gitignored) — caminho
// absoluto de máquina quebrava o mkdir no runner de CI (EACCES). O
// override por env preserva o fluxo local de quem coleta num diretório
// compartilhado fora do repo
const EVIDENCIAS_DIR =
  process.env.DESTAQUES_EVIDENCIAS_DIR ??
  "test-results/evidencias/031-destaques";
const EVIDENCIAS_JOVEM_DIR =
  process.env.DESTAQUES_EVIDENCIAS_JOVEM_DIR ??
  "test-results/evidencias/031-destaques-jovem";

const FAB = '[aria-controls="painel-assistente"]';

function salvarEvidencia(nome: string, dir = EVIDENCIAS_DIR) {
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, nome);
}

async function instalarObservadoresPerf(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as {
      __destCls?: number;
      __destLongTasks?: number[];
    };
    win.__destCls = 0;
    win.__destLongTasks = [];

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value?: number;
            hadRecentInput?: boolean;
          };
          if (!shift.hadRecentInput && typeof shift.value === "number") {
            win.__destCls = (win.__destCls ?? 0) + shift.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {
      // navegador sem layout-shift
    }

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            win.__destLongTasks?.push(entry.duration);
          }
        }
      }).observe({ type: "longtask", buffered: false });
    } catch {
      // navegador sem longtask
    }
  });
}

async function colisoesDoFab(page: Page) {
  return page.evaluate((sel) => {
    const fab = document.querySelector(sel);
    if (!fab) return [];
    const f = fab.getBoundingClientRect();
    const toca = (r: DOMRect) =>
      r.left < f.right &&
      r.right > f.left &&
      r.top < f.bottom &&
      r.bottom > f.top;
    const alvos = document.querySelectorAll<HTMLElement>(
      [
        "main a[href], main button, main input, main select, main textarea, main summary",
        'main [role="tab"], main [role="tablist"], main [role="status"], main [role="alert"]',
        "nav a[href], nav button",
        "footer a[href], footer button",
      ].join(",")
    );
    const preso = (el: HTMLElement) => {
      for (let n: HTMLElement | null = el; n; n = n.parentElement) {
        const p = getComputedStyle(n).position;
        if (p === "fixed" || p === "sticky") return true;
      }
      return false;
    };
    const nav = document.querySelector<HTMLElement>(
      'nav[aria-label="Navegação principal"].fixed.bottom-0'
    );
    const navTop = nav?.getBoundingClientRect().top ?? Infinity;
    return [...alvos]
      .filter((el) => !fab.contains(el) && !el.contains(fab))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(
        ({ el, r }) =>
          r.width > 0 &&
          r.height > 0 &&
          r.top < navTop &&
          toca(r) &&
          preso(el)
      )
      .map(({ el }) =>
        (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName)
          .trim()
          .slice(0, 60)
      );
  }, FAB);
}

async function auditarOverflowCartoes(page: Page) {
  return page.evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>("[data-destaque-card]")];
    return cards.map((card) => {
      const h3 = card.querySelector("h3");
      const corpo = card.querySelector("[data-destaque-corpo]");
      const rodape = card.querySelector(".mt-auto");
      const h3Box = h3?.getBoundingClientRect();
      const corpoBox = corpo?.getBoundingClientRect();
      const rodapeBox = rodape?.getBoundingClientRect();
      return {
        id: card.dataset.destaqueCard,
        verticalCardOverflow: card.scrollHeight > card.clientHeight + 1,
        horizontalCardOverflow: card.scrollWidth > card.clientWidth + 1,
        tituloOverflow: h3 ? h3.scrollWidth > h3.clientWidth + 1 : false,
        colisaoCorpoRodape:
          Boolean(corpoBox && rodapeBox && corpoBox.bottom > rodapeBox.top + 1),
        colisaoTituloCorpo:
          Boolean(h3Box && corpoBox && h3Box.bottom > corpoBox.top + 1),
      };
    });
  });
}

test.describe("destaques da equipe e coordenação (T016–T023 / T063)", () => {
  test("mentor demo 375x667 e 1440x900: ordem, CLS, overflow vertical/horizontal zero, APG, live region, T063 #avisos e FAB", async ({
    page,
  }) => {
    await instalarObservadoresPerf(page);
    await entrarNaDemo(page, "mentor_dpp");

    // 1. Mobile 375x667
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const regiao = page.getByRole("region", { name: "Destaques e avisos" });
    await expect(regiao).toBeVisible();
    await expect(regiao).toHaveAttribute("aria-roledescription", "carrossel");

    // Ordem estável: urgente -> campanha -> termo (sem TermoBanner solto
    // duplicado). O slot da campanha entra na demo da home do mentor DPP
    // desde a fatia demo-banners — o card contribui um h3 "Deixa em dia".
    const titulos = await regiao
      .locator("ul > li h3")
      .evaluateAll((els) => els.map((e) => e.textContent?.trim()));
    // o eyebrow virou prefixo sr-only dentro do h3 (05f83198) — o
    // textContent completo carrega "Urgente: "/"Cadastro: "
    expect(titulos).toEqual([
      "Urgente: Registro do encontro fecha na sexta",
      "Deixa em dia",
      "Cadastro: Assine o termo de adesão",
    ]);
    // dedupe sem exact: o h3 agora inclui o prefixo sr-only, e o match
    // por substring continua pegando qualquer TermoBanner solto duplicado
    await expect(page.getByText("Assine o termo de adesão")).toHaveCount(1);

    // Live region vazia no load inicial (e após janela do nudge)
    const live = regiao.locator('[aria-live="polite"]');
    await expect(live).toHaveText("");
    await page.waitForTimeout(1500);
    await expect(live).toHaveText("");

    // Zero overflow horizontal da página e zero overflow/colisão interna dos cartões
    const ov375 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(ov375.scrollWidth).toBeLessThanOrEqual(ov375.clientWidth);
    const auditoria375 = await auditarOverflowCartoes(page);
    for (const item of auditoria375) {
      expect(item.verticalCardOverflow).toBe(false);
      expect(item.horizontalCardOverflow).toBe(false);
      expect(item.tituloOverflow).toBe(false);
      expect(item.colisaoCorpoRodape).toBe(false);
      expect(item.colisaoTituloCorpo).toBe(false);
    }

    const colisoes375 = await colisoesDoFab(page);
    expect(colisoes375).toEqual([]);

    await page.screenshot({
      path: salvarEvidencia("mentor-375-light.png"),
      fullPage: false,
    });

    // 2. Desktop 1440x900 light + dark + teclado APG + T063
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);

    const ov1440 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(ov1440.scrollWidth).toBeLessThanOrEqual(ov1440.clientWidth);

    const auditoria1440 = await auditarOverflowCartoes(page);
    for (const item of auditoria1440) {
      expect(item.verticalCardOverflow).toBe(false);
      expect(item.horizontalCardOverflow).toBe(false);
      expect(item.tituloOverflow).toBe(false);
      expect(item.colisaoCorpoRodape).toBe(false);
      expect(item.colisaoTituloCorpo).toBe(false);
    }

    await page.screenshot({
      path: salvarEvidencia("mentor-1440-light.png"),
      fullPage: false,
    });

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: salvarEvidencia("mentor-1440-dark.png"),
      fullPage: false,
    });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.waitForTimeout(200);

    // Teclado APG e live region manual
    const scrollport = regiao.getByLabel(
      "Lista de destaques. Use as setas esquerda e direita para navegar."
    );
    await scrollport.focus();
    await page.keyboard.press("ArrowRight");
    await expect(live).toContainText("Mostrando destaque 2 de 3", {
      timeout: 2000,
    });
    await page.keyboard.press("Home");
    await expect(live).toContainText("Mostrando destaque 1 de 3", {
      timeout: 2000,
    });

    // T063: clicar no aviso abre #avisos automaticamente e mantém âncora visível
    const detailsAvisos = page.locator("details#avisos");
    await expect(detailsAvisos).not.toHaveAttribute("open", "");
    await regiao
      .getByRole("link", { name: /Registro do encontro fecha na sexta/ })
      .click();
    await expect(detailsAvisos).toHaveAttribute("open", "");

    const cls = await page.evaluate(
      () =>
        (window as unknown as { __destCls?: number }).__destCls ?? 0
    );
    expect(cls).toBeLessThan(0.01);
  });

  test("coordenação demo 375x667 e 1440x900: avisos sem campanha pessoal e zero overflow", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    const regiao = page.getByRole("region", { name: "Destaques e avisos" });
    await expect(regiao).toBeVisible();
    const titulos = await regiao
      .locator("ul > li h3")
      .evaluateAll((els) => els.map((e) => e.textContent?.trim()));
    // mesmo prefixo sr-only do eyebrow no textContent do h3 (05f83198)
    expect(titulos).toEqual([
      "Urgente: Registro do encontro fecha na sexta",
      "Importante: Reunião de supervisão na quinta",
    ]);
    await expect(regiao.getByText(/Campanha Deixa em dia/i)).toHaveCount(0);

    const ov375 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(ov375.scrollWidth).toBeLessThanOrEqual(ov375.clientWidth);
    expect(await colisoesDoFab(page)).toEqual([]);

    await page.screenshot({
      path: salvarEvidencia("coord-375-light.png"),
      fullPage: false,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: salvarEvidencia("coord-1440-light.png"),
      fullPage: false,
    });

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: salvarEvidencia("coord-1440-dark.png"),
      fullPage: false,
    });
  });


  test("especialista demo (1 card operacional): faixa compacta sem controles de carrossel", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_especialista");
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");

    await expect(
      page.getByRole("region", { name: "Destaques e avisos" })
    ).toHaveCount(0);
    const faixa = page.locator('[data-destaque-modo="faixa"]');
    await expect(faixa).toBeVisible();
    await expect(faixa).toContainText("Assine o termo de adesão");
    const box = await faixa.boundingBox();
    expect(box?.height ?? 999).toBeLessThanOrEqual(96);
    const abaixoDaFaixaTop = await page.evaluate(() => {
      const faixaEl = document.querySelector('[data-destaque-modo="faixa"]');
      const secao = faixaEl?.closest("section");
      const proximo = secao?.nextElementSibling as HTMLElement | null;
      return proximo ? proximo.getBoundingClientRect().top : null;
    });
    if (abaixoDaFaixaTop !== null) {
      expect(abaixoDaFaixaTop).toBeLessThan(667);
    }
    expect(await colisoesDoFab(page)).toEqual([]);

    await page.screenshot({
      path: salvarEvidencia("especialista-faixa-375-light.png"),
      fullPage: false,
    });
  });

  test("reducedMotion: reduce — sem nudge, sem scroll-behavior smooth e sem animação scroll-driven", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/");

    const regiao = page.getByRole("region", { name: "Destaques e avisos" });
    await expect(regiao).toBeVisible();
    await page.waitForTimeout(1500);

    const checks = await regiao.evaluate((el) => {
      const scrollport = el.querySelector<HTMLElement>("[tabindex='0']");
      const firstLi = el.querySelector<HTMLElement>("ul > li");
      return {
        scrollBehavior: scrollport
          ? getComputedStyle(scrollport).scrollBehavior
          : null,
        slideAnim: firstLi ? getComputedStyle(firstLi).animationName : null,
        nudgeFlag: window.sessionStorage.getItem("realiza:destaques-nudge-v1"),
      };
    });
    expect(checks.scrollBehavior).toBe("auto");
    expect(checks.slideAnim).toBe("none");
    expect(checks.nudgeFlag).toBeNull();

    await context.close();
  });

  test("jovem demo 375x667 (touch) e 1440x900 (light/dark): ordem canônica, dedupe em JovemParaFazer, CLS < 0.01, zero overflow e FAB", async ({
    browser,
  }) => {
    // 1. Mobile 375x667 com touch (light e dark)
    const ctxMobile = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await ctxMobile.newPage();
    await instalarObservadoresPerf(page);
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem");

    const proximo = page.locator('section[aria-labelledby="proximo-titulo"]');
    const fazer = page.locator('section[aria-labelledby="fazer-titulo"]');
    // a massa demo da Bia traz pedidos vivos: a linha de ajuda vira o
    // andamento do pedido (link pra conversa em #apoio) e o gesto de
    // abrir um novo encolhe pro botão "Pedir ajuda" ao lado — o texto
    // inteiro "Precisa de ajuda? Fale com a equipe" só existe sem pedido
    const ajuda = page.getByRole("button", {
      name: "Pedir ajuda",
      exact: true,
    });
    const pedidoVivo = page.getByRole("link", {
      name: /respondeu seu pedido|está cuidando do seu pedido|Pedido em aberto/,
    });
    // Na demo (Bia), termo-mentorando é 1 item operacional -> faixa ou região
    const destaque = page.locator(
      'section[aria-label="Destaque"], section[aria-label="Destaques e avisos"]'
    );

    await expect(proximo).toBeVisible();
    await expect(destaque).toBeVisible();
    await expect(fazer).toBeVisible();
    await expect(pedidoVivo).toBeVisible();
    await expect(ajuda).toBeVisible();

    // Ordem canônica: ProximoEncontro -> destaques -> JovemParaFazer -> PedirAjudaLinha
    const ordemOk = await page.evaluate(() => {
      const p = document.querySelector('section[aria-labelledby="proximo-titulo"]');
      const d = document.querySelector(
        'section[aria-label="Destaque"], section[aria-label="Destaques e avisos"]'
      );
      const f = document.querySelector('section[aria-labelledby="fazer-titulo"]');
      // com pedido vivo a linha é link + botão "Pedir ajuda" na mesma
      // faixa vertical — o botão ancora a posição em qualquer estado
      const a = [...document.querySelectorAll("button")].find(
        (b) => b.textContent?.trim() === "Pedir ajuda"
      );
      if (!p || !d || !f || !a) return false;
      const pos = (el: Element) => el.getBoundingClientRect().top;
      return (
        pos(p) < pos(d) &&
        pos(d) < pos(f) &&
        pos(f) < pos(a) &&
        !d.contains(a)
      );
    });
    expect(ordemOk).toBe(true);

    // Dedupe: documento promovido aos destaques NÃO aparece dentro de JovemParaFazer
    await expect(destaque.locator('a[href^="/assinar/"]')).toHaveCount(1);
    await expect(fazer.locator('a[href^="/assinar/"]')).toHaveCount(0);
    // Sem LembreteDisponibilidade solto duplicado (Bia tem disponibilidade preenchida)
    await expect(
      page.getByRole("link", { name: /Informe seus horários/ })
    ).toHaveCount(0);
    // Seções integrais permanecem na página como destino mestre-detalhe
    await expect(
      page.locator('section[aria-labelledby="docs-titulo"]')
    ).toBeVisible();
    await expect(page.locator("#avisos")).toBeVisible();

    // Zero overflow horizontal e zero colisão interna dos cards
    const ov375 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(ov375.scrollWidth).toBeLessThanOrEqual(ov375.clientWidth);
    const auditoria375 = await auditarOverflowCartoes(page);
    for (const item of auditoria375) {
      expect(item.verticalCardOverflow).toBe(false);
      expect(item.horizontalCardOverflow).toBe(false);
      expect(item.tituloOverflow).toBe(false);
      expect(item.colisaoCorpoRodape).toBe(false);
      expect(item.colisaoTituloCorpo).toBe(false);
    }
    expect(await colisoesDoFab(page)).toEqual([]);

    await page.screenshot({
      path: salvarEvidencia("jovem-375-light.png", EVIDENCIAS_JOVEM_DIR),
      fullPage: false,
    });

    // Rola até o slot de destaques + JovemParaFazer para garantir visibilidade completa
    await destaque.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({
      path: salvarEvidencia(
        "jovem-375-light-destaques-slot.png",
        EVIDENCIAS_JOVEM_DIR
      ),
      fullPage: false,
    });
    expect(await colisoesDoFab(page)).toEqual([]);

    // Dark mobile 375x667
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.documentElement.classList.add("dark");
    });
    await page.waitForTimeout(250);
    await page.screenshot({
      path: salvarEvidencia("jovem-375-dark.png", EVIDENCIAS_JOVEM_DIR),
      fullPage: false,
    });
    await ctxMobile.close();

    // 2. Desktop 1440x900 light + dark + CLS < 0.01
    const ctxDesktop = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const pageDesktop = await ctxDesktop.newPage();
    await instalarObservadoresPerf(pageDesktop);
    await entrarNaDemo(pageDesktop, "mentorado");
    await pageDesktop.goto("/jovem");

    await expect(
      pageDesktop.locator(
        'section[aria-label="Destaque"], section[aria-label="Destaques e avisos"]'
      )
    ).toBeVisible();
    await expect(
      pageDesktop.locator('section[aria-labelledby="fazer-titulo"]')
    ).toBeVisible();

    const ov1440 = await pageDesktop.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(ov1440.scrollWidth).toBeLessThanOrEqual(ov1440.clientWidth);

    const cls = await pageDesktop.evaluate(
      () => (window as unknown as { __destCls?: number }).__destCls ?? 0
    );
    expect(cls).toBeLessThan(0.01);

    await pageDesktop.screenshot({
      path: salvarEvidencia("jovem-1440-light.png", EVIDENCIAS_JOVEM_DIR),
      fullPage: false,
    });

    await pageDesktop.evaluate(() =>
      document.documentElement.classList.add("dark")
    );
    await pageDesktop.waitForTimeout(250);
    await pageDesktop.screenshot({
      path: salvarEvidencia("jovem-1440-dark.png", EVIDENCIAS_JOVEM_DIR),
      fullPage: false,
    });

    await ctxDesktop.close();
  });
});
