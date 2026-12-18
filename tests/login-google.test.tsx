// @vitest-environment jsdom

import type { ReactNode } from "react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({
  params: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
}));

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn(),
  setSession: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, refresh: vi.fn() }),
  useSearchParams: () => nav.params,
}));

vi.mock("@/lib/supabase/client", () => ({
  createAuthClient: () => ({ auth }),
  createOtpClient: () => ({ auth }),
}));

function Passthrough({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
function tag(Tag: "div" | "span" | "img") {
  return function MotionTag({
    children,
    ...props
  }: Record<string, unknown> & { children?: ReactNode }) {
    const rest = { ...props };
    delete rest.initial;
    delete rest.animate;
    delete rest.exit;
    delete rest.transition;
    delete rest.layoutId;
    return <Tag {...rest}>{children}</Tag>;
  };
}
vi.mock("motion/react", () => ({
  AnimatePresence: Passthrough,
  motion: { div: tag("div"), span: tag("span"), img: tag("img") },
  useReducedMotion: () => true,
}));

import { LoginForm } from "@/app/login/login-form";
import { assentar, botao, clicar, digitar, montar, submeter } from "./dom";

beforeEach(() => {
  vi.clearAllMocks();
  nav.params = new URLSearchParams();
  document.cookie = "ultimo_metodo_login=; Path=/; Max-Age=0";
  history.replaceState(null, "", "/login");
  auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signInWithOAuth.mockResolvedValue({ data: { url: "https://accounts.google.com/o/oauth2/auth" }, error: null });
});

describe("LoginForm — Entrar com Google", () => {
  it("dispara signInWithOAuth com provider google e redirectTo preservando next", async () => {
    nav.params = new URLSearchParams("next=%2Fduplas%2F123");
    const { alvo, desmontar } = montar(<LoginForm />);

    const btn = botao(alvo, "Entrar com Google");
    expect(btn.className).toContain("min-h-11");
    expect(btn.querySelector("svg")).not.toBeNull();

    act(() => clicar(btn));
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain("Conectando com o Google");

    await assentar();

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${location.origin}/auth/confirm?next=%2Fduplas%2F123&origem=oauth`,
      },
    });
    desmontar();
  });

  it("rejeita next externo (open redirect) ao montar o redirectTo", async () => {
    nav.params = new URLSearchParams("next=//evil.com");
    const { alvo, desmontar } = montar(<LoginForm />);

    act(() => clicar(botao(alvo, "Entrar com Google")));
    await assentar();

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${location.origin}/auth/confirm?next=%2F&origem=oauth`,
      },
    });
    desmontar();
  });

  it("exibe erro em pt-BR e move o foco para o alerta quando signInWithOAuth falha", async () => {
    auth.signInWithOAuth.mockResolvedValue({
      data: { url: null },
      error: { message: "provider not enabled" },
    });
    const { alvo, desmontar } = montar(<LoginForm />);

    const btn = botao(alvo, "Entrar com Google");
    act(() => clicar(btn));
    await assentar();

    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("Não foi possível iniciar o acesso com o Google");
    expect(document.activeElement).toBe(alerta);
    expect(btn.disabled).toBe(false);
    desmontar();
  });

  it("loga o erro bruto do signInWithOAuth pra ops sem mostrar o texto do SDK na tela", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    auth.signInWithOAuth.mockResolvedValue({
      data: { url: null },
      error: { name: "AuthApiError", code: "validation_failed", status: 400, message: "Unsupported provider: provider is not enabled" },
    });
    const { alvo, desmontar } = montar(<LoginForm />);

    act(() => clicar(botao(alvo, "Entrar com Google")));
    await assentar();

    expect(log).toHaveBeenCalledWith(
      "login google: signInWithOAuth falhou",
      expect.objectContaining({
        code: "validation_failed",
        status: 400,
        message: "Unsupported provider: provider is not enabled",
      })
    );
    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("Não foi possível iniciar o acesso com o Google. Tente de novo.");
    expect(alerta?.textContent).not.toContain("provider");
    log.mockRestore();
    desmontar();
  });

  it("?motivo=sessao mostra o aviso de sessão expirada inline (role=alert)", () => {
    nav.params = new URLSearchParams("motivo=sessao");
    const { alvo, desmontar } = montar(<LoginForm />);

    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("Sua sessão expirou. Entre de novo para continuar.");
    expect(document.activeElement).toBe(alerta);
    desmontar();
  });

  it("?erro=google-expirado mostra a copy nova e o form segue vivo", () => {
    nav.params = new URLSearchParams("erro=google-expirado&next=%2Fduplas");
    const { alvo, desmontar } = montar(<LoginForm />);

    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("O acesso pelo Google expirou ou já foi usado");
    expect(botao(alvo, "Entrar com Google").disabled).toBe(false);
    desmontar();
  });

  it("tentar de novo limpa ?erro= da URL e preserva next", async () => {
    history.replaceState(null, "", "/login?erro=google-instavel&next=%2Fduplas%2F1");
    nav.params = new URLSearchParams("erro=google-instavel&next=%2Fduplas%2F1");
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(alvo.querySelector('[role="alert"]')?.textContent).toContain("instável");

    act(() => clicar(botao(alvo, "Entrar com Google")));
    await assentar();

    expect(location.pathname).toBe("/login");
    expect(location.search).toBe("?next=%2Fduplas%2F1");
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
    desmontar();
  });

  it("trocar o modo dispensa o aviso e limpa ?motivo= da URL", () => {
    history.replaceState(null, "", "/login?motivo=sessao&next=%2Fagenda");
    nav.params = new URLSearchParams("motivo=sessao&next=%2Fagenda");
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(alvo.querySelector('[role="alert"]')).not.toBeNull();

    const radioSenha = alvo.querySelector<HTMLInputElement>('input[name="modo-login"][value="senha"]')!;
    act(() => clicar(radioSenha));

    expect(location.search).toBe("?next=%2Fagenda");
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
    desmontar();
  });

  it("mantém o formulário visível e mostra alerta com Pedir acesso quando volta com ?erro=google-nao-cadastrado", () => {
    nav.params = new URLSearchParams("erro=google-nao-cadastrado");
    const { alvo, desmontar } = montar(<LoginForm />);

    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("E-mail não cadastrado");
    expect(alerta?.querySelector('a[href^="mailto:mentoria@realiza.vc"]')?.textContent).toBe("Pedir acesso");
    expect(botao(alvo, "Entrar com Google")).toBeTruthy();
    desmontar();
  });
});

describe("LoginForm — selo 'Usado por último'", () => {
  function selos(alvo: HTMLElement) {
    return [...alvo.querySelectorAll("[data-selo-ultimo]")];
  }
  function labelDe(alvo: HTMLElement, id: "link" | "senha") {
    return alvo.querySelector(`input[name="modo-login"][value="${id}"]`)!.closest("label")!;
  }

  it("sem cookie não mostra selo nenhum", () => {
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(alvo.textContent).not.toContain("Usado por último");
    expect(selos(alvo)).toHaveLength(0);
    desmontar();
  });

  it("valor desconhecido no cookie não mostra selo", () => {
    document.cookie = "ultimo_metodo_login=facebook; Path=/";
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(selos(alvo)).toHaveLength(0);
    desmontar();
  });

  it("cookie google → selo só no botão do Google", () => {
    document.cookie = "ultimo_metodo_login=google; Path=/";
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(selos(alvo)).toHaveLength(1);
    expect(botao(alvo, "Entrar com Google").textContent).toContain("Usado por último");
    expect(labelDe(alvo, "link").textContent).not.toContain("Usado por último");
    expect(labelDe(alvo, "senha").textContent).not.toContain("Usado por último");
    desmontar();
  });

  it("cookie senha → selo só no controle Senha", () => {
    document.cookie = "ultimo_metodo_login=senha; Path=/";
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(selos(alvo)).toHaveLength(1);
    expect(labelDe(alvo, "senha").textContent).toContain("Usado por último");
    expect(botao(alvo, "Entrar com Google").textContent).not.toContain("Usado por último");
    desmontar();
  });

  it("cookie link → selo só no controle Link por e-mail", () => {
    document.cookie = "ultimo_metodo_login=link; Path=/";
    const { alvo, desmontar } = montar(<LoginForm />);
    expect(selos(alvo)).toHaveLength(1);
    expect(labelDe(alvo, "link").textContent).toContain("Usado por último");
    desmontar();
  });

  it("entrar com senha com sucesso grava ultimo_metodo_login=senha (só o método)", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
    const { alvo, desmontar } = montar(<LoginForm />);
    act(() => clicar(alvo.querySelector('input[name="modo-login"][value="senha"]')!));
    act(() => digitar(alvo.querySelector<HTMLInputElement>("#email")!, "pessoa@exemplo.org"));
    act(() => digitar(alvo.querySelector<HTMLInputElement>("#senha")!, "segredo-123"));
    act(() => submeter(alvo.querySelector("form")!));
    await assentar();

    expect(nav.push).toHaveBeenCalled();
    expect(document.cookie).toContain("ultimo_metodo_login=senha");
    expect(document.cookie).not.toContain("pessoa");
    desmontar();
  });

  it("senha errada não grava o cookie", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: "Invalid login credentials", code: "invalid_credentials" },
    });
    const { alvo, desmontar } = montar(<LoginForm />);
    act(() => clicar(alvo.querySelector('input[name="modo-login"][value="senha"]')!));
    act(() => digitar(alvo.querySelector<HTMLInputElement>("#email")!, "pessoa@exemplo.org"));
    act(() => digitar(alvo.querySelector<HTMLInputElement>("#senha")!, "x"));
    act(() => submeter(alvo.querySelector("form")!));
    await assentar();

    expect(document.cookie).not.toContain("ultimo_metodo_login=");
    desmontar();
  });
});
