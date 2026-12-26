import { entrarNaDemo, expect, test } from "../helpers";

// REALIZA-520 — "Sua semana" nas três homes do demo: o combinado dentro
// do hero do jovem (d-ok tem plano ativo proposto pelo Ricardo), a seção
// fundida no card do mentor e a fila "Precisa de você hoje" do staff
// (d-pend tem proposta da equipe expirando; d-risco tem plano contestado
// ontem). O recesso da T1 não entra: começa em mais de 45 dias.

const D_OK = "de000000-0000-4000-8000-000000001537"; // Ricardo × Ana
const D_PEND = "de000000-0000-4000-8000-000000001538"; // Carlos × Caio
const D_RISCO = "de000000-0000-4000-8000-000000001539"; // Fernanda × Dandara

test.describe("Sua semana — jovem", () => {
  test("o combinado mora em Para fazer agora: status, ritmo, CTAs", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentorado");
    await page.goto("/jovem");
    // o hero da Bia aponta a sessão de especialista (sábado) — o vínculo
    // "este é o Nº" só aparece quando o encontro em destaque é passo do
    // plano (exercido no card do mentor). Aqui ficam status, ritmo,
    // progresso e os gestos no mesmo lugar do hero
    // uma vez só, em "Para fazer agora": a linha "Seu plano" abre o resto
    const paraFazer = page.locator('section[aria-labelledby="fazer-titulo"]');
    await paraFazer.getByRole("button", { name: /^Seu plano/ }).click();
    await expect(page.getByText("Pra ficar em dia")).toBeVisible();
    await expect(
      page.getByText("até 2 encontros por semana")
    ).toBeVisible();
    await expect(
      page.getByText(/Próximo: \d+º encontro, sugestão/)
    ).toBeVisible();
    const ver = page.getByRole("link", { name: "Ver o plano" });
    await expect(ver).toHaveAttribute("href", "/jovem/combinado");
    // janela de contestação aberta (nenhum passo feito depois da proposta)
    await expect(
      page.getByRole("button", { name: "Não serve pra mim" })
    ).toBeVisible();
  });
});

test.describe("Sua semana — mentor", () => {
  test("o card da dupla funde plano + próximo passo, sem banner solto", async ({
    page,
  }) => {
    await entrarNaDemo(page, "mentor_dpp");
    await page.goto("/");
    // o plano mora atrás de uma linha no cartão da d-ok (única com plano)
    await page.getByRole("button", { name: /Plano pra ficar em dia/ }).click();
    const semana = page.locator('[data-slot="semana-plano-faixa"]');
    await expect(semana.getByText("Pra ficar em dia")).toBeVisible();
    // o mentor propôs — "você combinou", nunca o próprio nome
    await expect(
      semana.getByText(/encontro faz parte do plano que você combinou\./)
    ).toBeVisible();
    await expect(
      semana.getByRole("link", { name: "Ver o plano" })
    ).toHaveAttribute("href", `/duplas/${D_OK}/combinado`);
    // passo pendente → o CTA leva direto pro lugar de confirmar
    await expect(
      semana.getByRole("link", { name: "Confirmar data" })
    ).toHaveAttribute("href", `/duplas/${D_OK}#acordos`);
    // disclosure em linha do próximo passo: o roteiro do número vem do
    // catálogo do papel, sem navegação dropdown
    const disclosure = semana.locator("details", {
      hasText: /Roteiro e materiais do \d+º encontro/,
    });
    await expect(disclosure).toBeVisible();
    await disclosure.locator("summary").click();
    // o roteiro do plano substitui o link do corpus quando existe —
    // nesta dupla, o próximo marcado é o 5º
    await expect(
      disclosure.getByRole("link", { name: /Roteiro do 5º encontro/ })
    ).toHaveAttribute("href", `/duplas/${D_OK}/roteiro/5`);
  });
});

test.describe("Precisa de você hoje — staff", () => {
  test("coordenação vê o plano na linha da dupla, uma vez só", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    await page.goto("/");
    const fila = page.locator("section", {
      has: page.getByRole("heading", { name: "Precisa de você hoje" }),
    });
    // os dias são relativos à data de build do dataset (cache 6h): vale o
    // prefixo, não a contagem
    const caio = fila.locator("li").filter({ hasText: "Caio" });
    await expect(caio).toHaveCount(1);
    await expect(caio).toContainText(/Proposta expira/);
    await expect(
      caio.getByRole("link", { name: "Ver a proposta" })
    ).toHaveAttribute("href", `/duplas/${D_PEND}#acordos`);
    const dandara = fila.locator("li").filter({ hasText: "Dandara" });
    await expect(dandara).toHaveCount(1);
    await expect(dandara).toContainText(/Plano contestado/);
    await expect(
      dandara.getByRole("link", { name: "Retomar o plano" })
    ).toHaveAttribute("href", `/duplas/${D_RISCO}#acordos`);
    // quem já está na fila não volta numa segunda lista
    await expect(
      page.getByRole("heading", { name: "Planos e recessos" })
    ).toHaveCount(0);
  });

  test("âncora do recesso existe na ficha e staff não ganha gesto da dupla", async ({
    page,
  }) => {
    await entrarNaDemo(page, "coordenacao");
    // a d-pend (T1) tem recesso sem decisão — a âncora monta nos dois
    // mundos: o card standalone ou o bloco dentro do "ficar em dia"
    await page.goto(`/duplas/${D_PEND}#recesso-dupla`);
    const recesso = page.locator("#recesso-dupla");
    await expect(recesso).toBeVisible();
    await expect(recesso).toContainText(/recesso(s)? (do programa|no caminho)/i);
    // staff acompanha e cobra — os botões de decidir são da dupla (0225)
    await expect(recesso).toContainText(/a decisão é da dupla/i);
    await expect(
      recesso.getByRole("button", { name: /Vamos pausar os encontros/ })
    ).toHaveCount(0);
  });

  test("auxiliar vê a mesma fila no escopo dele", async ({
    page,
  }) => {
    await entrarNaDemo(page, "supervisor");
    await page.goto("/");
    const fila = page.locator("section", {
      has: page.getByRole("heading", { name: "Precisa de você hoje" }),
    });
    // Paulo supervisiona a d-pend e a T2 inteira; a d-risco é da
    // Beatriz em T1 — fora do escopo dele
    await expect(fila.locator("li").filter({ hasText: "Dandara" })).toHaveCount(0);
    await expect(
      fila
        .locator("li")
        .filter({ hasText: "Caio" })
        .getByRole("link", { name: "Ver a proposta" })
    ).toHaveAttribute("href", `/duplas/${D_PEND}#acordos`);
  });
});
