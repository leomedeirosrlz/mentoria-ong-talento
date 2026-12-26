import {
  appEnvOk,
  buscarViaServiceRole,
  expect,
  inserirViaServiceRole,
  limparViaServiceRole,
  loginComSenha,
  test,
} from "../helpers";

// Badge por abertura contra backend real. A fixture é o mentor e2e; as rows
// criadas aqui levam prefixo próprio e são apagadas no fim. A baseline é por
// conta, então o piso remove a row antes do fluxo: sem ela o primeiro painel
// usa o fallback legado e a primeira abertura é o evento que o teste mede.
const EMAIL = process.env.E2E_MENTOR_EMAIL ?? "";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";
const MENTOR_PROFILE = "e2e00000-0000-4000-8000-000000000010";
const PREFIXO = "A2E2E-NOTIF-";

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");

async function limparPiso() {
  await Promise.all([
    limparViaServiceRole(
      "notificacoes",
      `profile_id=eq.${MENTOR_PROFILE}&titulo=like.${PREFIXO}*`
    ),
    limparViaServiceRole(
      "notificacao_painel_estado",
      `profile_id=eq.${MENTOR_PROFILE}`
    ),
  ]);
}

async function inserirAviso(titulo: string, createdAt: string) {
  return inserirViaServiceRole("notificacoes", {
    profile_id: MENTOR_PROFILE,
    tipo: "lembrete",
    titulo,
    corpo: "row de teste do contrato de abertura do painel",
    href: null,
    lida_em: null,
    created_at: createdAt,
  });
}

test.beforeEach(limparPiso);
test.afterAll(limparPiso);

test("abrir zera sem marcar; chegada com painel aberto volta a contar; marcar tudo reconcilia", async ({
  page,
}) => {
  const agora = Date.now();
  const tituloInicial = `${PREFIXO}inicial`;
  const tituloCorrida = `${PREFIXO}corrida`;
  await inserirAviso(tituloInicial, new Date(agora - 1000).toISOString());

  await loginComSenha(page, EMAIL, SENHA);
  await page.goto("/");

  const sino = page.getByRole("button", { name: /^Notificações/ }).first();
  await expect(sino).toHaveAttribute("aria-label", /Notificações, \d+ novas?/);
  await sino.click();

  const popover = page.getByRole("dialog", { name: "Notificações" });
  await expect(popover).toBeVisible();
  await expect(sino).toHaveAttribute("aria-label", "Notificações", {
    timeout: 10_000,
  });

  const inicial = popover.locator("li", { hasText: tituloInicial });
  await expect(inicial).toBeVisible();
  // a abertura reconhece a leva na baseline, mas não é leitura por item
  await expect(
    inicial.getByRole("button", { name: "Marcar como lida" })
  ).toBeVisible();

  // chegada posterior à listagem que a abertura reconheceu: sem esperar o
  // poll de 60s, o visibilitychange sintético dispara o refetch do provider
  await inserirAviso(tituloCorrida, new Date().toISOString());
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

  // ela aparece no painel ainda aberto; fechar não a reconhece — o badge
  // continua marcando a leva que chegou depois da última abertura confirmada
  const corrida = popover.locator("li", { hasText: tituloCorrida });
  await expect(corrida).toBeVisible({ timeout: 10_000 });
  await expect(sino).toHaveAttribute("aria-label", "Notificações, 1 nova");

  // marcar só o item novo não zera o badge: badge é chegada desde a abertura,
  // não contagem de não lidas
  await corrida.getByRole("button", { name: "Marcar como lida" }).click();
  await expect(corrida.getByText("Lida.", { exact: true })).toHaveCount(1);
  await expect(sino).toHaveAttribute("aria-label", "Notificações, 1 nova");

  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await expect(sino).toHaveAttribute("aria-label", "Notificações, 1 nova");

  // reabrir reconhece aquela leva e zera o badge sem virar leitura em massa
  await sino.click();
  await expect(popover).toBeVisible();
  await expect(sino).toHaveAttribute("aria-label", "Notificações", {
    timeout: 10_000,
  });
  await expect(
    inicial.getByRole("button", { name: "Marcar como lida" })
  ).toBeVisible();

  // uma segunda chegada depois dessa abertura é a leva reconciliada pela
  // ação em massa: o histórico fica lido e o badge zera sem apagar item
  const tituloSegunda = `${PREFIXO}segunda`;
  await inserirAviso(tituloSegunda, new Date().toISOString());
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    popover.locator("li", { hasText: tituloSegunda })
  ).toBeVisible({ timeout: 10_000 });
  await expect(sino).toHaveAttribute("aria-label", "Notificações, 1 nova");

  await popover.getByRole("button", { name: "Marcar todas como lidas" }).click();
  await expect(sino).toHaveAttribute("aria-label", "Notificações", {
    timeout: 10_000,
  });

  // baseline persistida server-side: um reload antes de qualquer nova abertura
  // já volta com badge zerado e os itens continuam lidos
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Notificações", exact: true }).first()
  ).toBeVisible();

  const rows = await buscarViaServiceRole<{ lida_em: string | null }[]>(
    "notificacoes",
    `select=lida_em&profile_id=eq.${MENTOR_PROFILE}&titulo=like.${PREFIXO}*`
  );
  expect(rows.length).toBeGreaterThanOrEqual(2);
  expect(rows.every((r) => r.lida_em != null)).toBe(true);
});
