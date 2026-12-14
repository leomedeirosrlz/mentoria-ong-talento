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
import { assentar, botao, clicar, montar } from "./dom";

beforeEach(() => {
  vi.clearAllMocks();
  nav.params = new URLSearchParams();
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
