import {
  appEnvOk,
  convergirDuplaAtiva,
  expect,
  loginComSenha,
  test,
} from "../helpers";

// WP7 (REALIZA-140) — "Progresso da jornada", o painel agregado do
// /materiais da coordenação/supervisão (RPC painel_instrumentos_jornada,
// 0096): o estado das 7 estações por dupla — fatos brutos sem respostas e
// sem tokens — resolvido contra o cronograma oficial da turma.
// REALIZA-194 (v5c): os KPIs quadrados viraram a faixa segmentada por
// instrumento × turma, a lista "fora da janela" tem teto de 5 + "ver as
// outras" e a matriz por dupla mora atrás do <details> "Ver a matriz por
// dupla" — os asserts abaixo abrem o details antes de conferir células.
//
// O que o staging garante pra este spec:
//   · as duplas e2e (…0030, …0070, a pausada …00f2, a híbrida …0140) são
//     DPP ativa/pausada → ao menos uma linha → o painel renderiza;
//   · o cronograma "Calendário oficial" já passou do enc. 5 → roda
//     inicial/visão/metas/PDM sem resposta contam como fora da janela →
//     o instrumento mais atrasado chega aberto, com o Lembrar na linha;
//   · specs NÃO escrevem aqui — o painel é leitura pura (o Lembrar de
//     verdade já tem cobertura própria em agenda-coordenacao).

const COORD_EMAIL = process.env.E2E_COORD_EMAIL ?? "e2e-coord@realiza.test";
const COORD_SENHA =
  process.env.E2E_COORD_PASSWORD || process.env.E2E_MENTOR_PASSWORD || "";
const SUP_EMAIL = "sup-e2e@realiza.test";
const MENTOR_EMAIL = process.env.E2E_MENTOR_EMAIL ?? "e2e-mentor@realiza.test";
// senha compartilhada das personas staff do seed (mentor, supervisor, híbrido)
const SENHA_STAFF = process.env.E2E_MENTOR_PASSWORD ?? "";
const DUPLA_ID =
  process.env.E2E_DUPLA_ID ?? "e2e00000-0000-4000-8000-000000000030";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

test.describe("coordenação — instrumentos da jornada em /materiais", () => {
  test.beforeEach(async () => {
    // a fila só lista duplas DPP ativas/pausadas — um spec vizinho que
    // recriou o encontro 16 deixou a fixture 'concluida' e a linha some
    await convergirDuplaAtiva(DUPLA_ID);
  });

  test("3 estados por instrumento, fila de atrasados e Lembrar o jovem", async ({
    page,
  }) => {
    await loginComSenha(page, COORD_EMAIL, COORD_SENHA);
    await page.goto("/materiais");

    // REALIZA-209: duas abas, a coord abre em Instrumentos
    const abas = page.getByRole("tablist", { name: "Seções de materiais" });
    await expect(abas.getByRole("tab")).toHaveCount(2);
    await expect(
      abas.getByRole("tab", { name: "Instrumentos" })
    ).toHaveAttribute("aria-selected", "true");

    const inst = page.locator('section[aria-labelledby="instrumentos-titulo"]');
    await expect(inst.getByText(/com atraso/)).toBeVisible();

    // cada linha aponta pra ficha e lembra o JOVEM, não o mentor
    const primeiro = inst.locator("article").first();
    await expect(
      primeiro.locator('a[href$="#instrumentos"]').first()
    ).toHaveAttribute("href", /^\/duplas\/.+#instrumentos$/);
    await expect(
      primeiro
        .getByRole("button", { name: /^(Lembrar|Lembrada)/ })
        .or(primeiro.getByText("pausada"))
        .first()
    ).toBeVisible();
    await expect(
      primeiro.getByRole("button", { name: /^Lembrar Mentor E2E/ })
    ).toHaveCount(0);

    await page.goto("/materiais?aba=biblioteca");
    await expect(
      page.getByRole("heading", { name: "Todos os encontros" })
    ).toBeVisible();
    await expect(page.locator("details")).toHaveCount(0);
  });

  // REALIZA-194 — a régua "Instrumentos do programa" do lado staff:
  // coord emite e lê respostas, card trancado é leitura pura pra todos.
  test("coord vê Enviar em lote e Ver respostas; trancado sem gesto nenhum", async ({
    page,
  }) => {
    await loginComSenha(page, COORD_EMAIL, COORD_SENHA);
    await page.goto("/materiais?aba=instrumentos");

    const instrumentos = page.locator(
      'section[aria-labelledby="instrumentos-titulo"]'
    );
    await expect(instrumentos).toBeVisible();

    // a fixture e2e tem dupla DPP sem link algum de visão → o lote dela
    // tem elegíveis, dentro do instrumento aberto
    const visao = instrumentos.locator("article", {
      hasText: "Construindo a sua Visão",
    });
    const abre = visao.getByRole("button", { name: /Construindo a sua Visão/ });
    if ((await abre.getAttribute("aria-expanded")) !== "true") await abre.click();
    await expect(
      visao.getByRole("button", { name: /Enviar em lote/ })
    ).toBeVisible();

    // REALIZA-331: a página do instrumento tem as respostas por dupla
    const abrir = visao.getByRole("link", { name: /^Abrir / });
    await expect(abrir).toHaveAttribute("href", /^\/materiais\/instrumentos\//);
    await abrir.click();
    await page.waitForURL(/\/materiais\/instrumentos\/[^/]+/);
    await expect(
      page.getByRole("navigation", { name: "Trocar de instrumento" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ficha" }).first()
    ).toBeVisible();
    await page.goBack();

    await expect(
      instrumentos.getByRole("link", { name: "Formulários" })
    ).toBeVisible();
  });

  // REALIZA-194 — fronteira de papel no staging real: o supervisor vê a
  // régua escopada com a data de liberação (leitura do programa) mas sem
  // nenhum gesto de coord; Lembrar segue, que é a ação do auxiliar.
  test("supervisor vê liberação e Lembrar, sem lote nem respostas", async ({
    page,
  }) => {
    await loginComSenha(page, SUP_EMAIL, SENHA_STAFF);
    await page.goto("/materiais");

    // Lembrar fica pro supervisor, direto pro jovem
    const instrumentos = page.locator(
      'section[aria-labelledby="instrumentos-titulo"]'
    );
    await expect(
      instrumentos
        .getByRole("button", { name: /^(Lembrar|Lembrada)/ })
        .or(instrumentos.getByText("pausada"))
        .first()
    ).toBeVisible();
    // nenhum gesto de coord
    await expect(
      instrumentos.getByRole("button", { name: /Enviar em lote/ })
    ).toHaveCount(0);
    await expect(
      instrumentos.getByRole("link", { name: "Formulários" })
    ).toHaveCount(0);
  });

  // o mentor lê o estado de cada jovem, com a ação ao lado
  test("mentor vê acervo primeiro e o estado do jovem com a ficha", async ({
    page,
  }) => {
    await loginComSenha(page, MENTOR_EMAIL, SENHA_STAFF);
    await page.goto("/materiais");
    await expect(
      page.getByRole("region", { name: "Resumo da biblioteca" })
    ).toBeVisible();

    await page.goto("/materiais?aba=instrumentos");
    const instrumentos = page.locator(
      'section[aria-labelledby="instrumentos-titulo"]'
    );
    await expect(instrumentos).toBeVisible();
    const naFicha = instrumentos
      .getByRole("link", { name: /^Abrir a ficha de / })
      .first();
    await expect(naFicha).toHaveAttribute(
      "href",
      `/duplas/${DUPLA_ID}?aba=instrumentos#instrumentos`
    );
    await expect(
      instrumentos.getByRole("button", { name: /Enviar em lote/ })
    ).toHaveCount(0);
  });
});
