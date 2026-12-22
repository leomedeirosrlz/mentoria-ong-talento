import type { Page } from "@playwright/test";
import { appEnvOk, expect, loginComSenha, pularOnboarding, test } from "../helpers";

// o alerta inline do form — o route announcer do Next também é role=alert
const alertaLogin = (page: Page) => page.locator('p[role="alert"]');

// Retorno do Google (OAuth) com erro — o GoTrue devolve ?error=… no
// redirectTo (/auth/confirm?…&origem=oauth). O spec exercita o callback em
// browser real: a página server mapeia o erro (login-erros.ts) e devolve ao
// /login com o alerta inline certo, o next preservado e o botão do Google
// pronto pra nova tentativa. Não faz login nem escreve no banco: os erros
// são os parâmetros literais que o GoTrue manda (internal/api/external.go,
// getErrorQueryString) — signup_disabled/email_exists chegam como
// error=access_denied COM error_code, e só a recusa na tela do Google vem
// sem código.

const CASOS: {
  nome: string;
  query: string;
  param: string;
  alerta: RegExp;
  next: string;
}[] = [
  {
    nome: "recusa na tela do Google",
    query: "error=access_denied&error_description=The+user+denied+the+request",
    param: "google-cancelado",
    alerta: /Entrada com Google cancelada/,
    next: "/duplas",
  },
  {
    nome: "e-mail fora da allowlist (trigger 0045)",
    query:
      "error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user%3A+cadastrados+do+programa",
    param: "google-nao-cadastrado",
    alerta: /E-mail não cadastrado/,
    next: "/agenda",
  },
  {
    nome: "signup desligado vem como access_denied + error_code",
    query:
      "error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance",
    param: "google-nao-cadastrado",
    alerta: /E-mail não cadastrado/,
    next: "/agenda",
  },
  {
    nome: "500 pelado de signup (ambíguo) não afirma causa",
    query:
      "error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user",
    param: "google-nao-liberado",
    alerta: /Não foi possível concluir a entrada com o Google/,
    next: "/agenda",
  },
  {
    nome: "conflito de identidade é neutro",
    query:
      "error=access_denied&error_code=email_exists&error_description=Email+address+already+registered",
    param: "google-conflito",
    alerta: /Tente entrar com seu e-mail e senha, ou pelo link de acesso/,
    next: "/agenda",
  },
  {
    nome: "provedor indisponível",
    query: "error=server_error&error_description=Unable+to+exchange+external+code",
    param: "google-instavel",
    alerta: /O acesso está instável agora/,
    next: "/agenda",
  },
  {
    nome: "retorno sem code nem error",
    query: "",
    param: "google-expirado",
    alerta: /O acesso pelo Google expirou ou já foi usado/,
    next: "/duplas",
  },
];

test.describe("login Google — erros do retorno OAuth", () => {
  for (const c of CASOS) {
    test(`${c.nome} → /login?erro=${c.param} com alerta e next`, async ({ page }) => {
      const q = `${c.query ? `${c.query}&` : ""}origem=oauth&next=${encodeURIComponent(c.next)}`;
      await page.goto(`/auth/confirm?${q}`);

      await expect(page).toHaveURL(/\/login\?/);
      const url = new URL(page.url());
      expect(url.searchParams.get("erro")).toBe(c.param);
      expect(url.searchParams.get("next")).toBe(c.next);

      const alerta = alertaLogin(page);
      await expect(alerta).toBeVisible();
      await expect(alerta).toContainText(c.alerta);
      // nada do texto cru do provedor na tela
      await expect(alerta).not.toContainText(/Database error|denied the request|already registered/);
      await expect(page.getByRole("button", { name: /Entrar com Google/ })).toBeEnabled();
    });
  }

  test("trocar de modo dispensa o alerta e tira ?erro= da URL sem perder next", async ({
    page,
  }) => {
    await page.goto(
      `/auth/confirm?error=server_error&error_description=x&origem=oauth&next=${encodeURIComponent("/agenda")}`
    );
    await expect(alertaLogin(page)).toContainText(/instável/);

    await page.getByText("Senha", { exact: true }).click();

    await expect(alertaLogin(page)).toHaveCount(0);
    await expect
      .poll(() => new URL(page.url()).searchParams.get("erro"))
      .toBeNull();
    expect(new URL(page.url()).searchParams.get("next")).toBe("/agenda");
  });

  test("?motivo=sessao do middleware vira aviso de sessão expirada", async ({ page }) => {
    await page.goto("/login?motivo=sessao");
    await expect(alertaLogin(page)).toContainText(
      "Sua sessão expirou. Entre de novo para continuar."
    );
  });

  test("next=/login não vira destino (loop) — cai na raiz", async ({ page }) => {
    await page.goto(`/auth/confirm?origem=oauth&next=${encodeURIComponent("/login")}`);
    await expect(page).toHaveURL(/\/login\?/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/");
  });
});

test.describe("login — selo 'Usado por último' (cookie local)", () => {
  test("sem cookie não mostra selo", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Entrar com Google/ })).toBeVisible();
    await expect(page.getByText("Usado por último")).toHaveCount(0);
  });

  test("cookie google marca só o botão do Google", async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: "ultimo_metodo_login", value: "google", url: baseURL ?? "http://localhost:3000" },
    ]);
    await page.goto("/login");
    const google = page.getByRole("button", { name: /Entrar com Google/ });
    await expect(google).toContainText("Usado por último");
    await expect(page.getByText("Usado por último")).toHaveCount(1);
  });

  test("cookie senha marca só o controle Senha", async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: "ultimo_metodo_login", value: "senha", url: baseURL ?? "http://localhost:3000" },
    ]);
    await page.goto("/login");
    await expect(page.getByRole("radio", { name: /Senha/ })).toBeVisible();
    await expect(page.locator("label", { has: page.getByRole("radio", { name: /Senha/ }) })).toContainText(
      "Usado por último"
    );
    await expect(page.getByRole("button", { name: /Entrar com Google/ })).not.toContainText(
      "Usado por último"
    );
  });
});

test.describe("login — selo gravado no sucesso real e mantido no logout", () => {
  test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula o login real");

  test("login por senha grava ultimo_metodo_login=senha e o selo sobrevive ao Sair", async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    await context.clearCookies();
    await loginComSenha(page, process.env.E2E_MENTOR_EMAIL!, process.env.E2E_MENTOR_PASSWORD!);
    const cookie = (await context.cookies()).find((c) => c.name === "ultimo_metodo_login");
    expect(cookie?.value).toBe("senha");
    expect(cookie?.httpOnly).toBe(false);
    expect(cookie?.sameSite).toBe("Lax");

    await pularOnboarding(page);
    await page.getByRole("button", { name: "Sair", exact: true }).first().click();
    await page.waitForURL(/\/login/, { timeout: 30_000 });

    const depois = (await context.cookies()).find((c) => c.name === "ultimo_metodo_login");
    expect(depois?.value).toBe("senha");
    await expect(
      page.locator("label", { has: page.getByRole("radio", { name: /Senha/ }) })
    ).toContainText("Usado por último");
  });
});
