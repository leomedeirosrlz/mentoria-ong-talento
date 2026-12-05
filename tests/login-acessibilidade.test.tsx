// @vitest-environment jsdom

// 030 — hierarquia do login e foco no erro: um único h1 ("Entrar") em
// qualquer viewport, nome do programa como texto, e falha de senha leva o
// foco ao role=alert em vez de devolver document.activeElement pro body.

import { act } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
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
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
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
    initial: _i,
    animate: _a,
    exit: _e,
    transition: _t,
    layoutId: _l,
    ...rest
  }: Record<string, unknown> & { children?: ReactNode }) {
    return <Tag {...rest}>{children}</Tag>;
  };
}
vi.mock("motion/react", () => ({
  AnimatePresence: Passthrough,
  motion: { div: tag("div"), span: tag("span"), img: tag("img") },
  useReducedMotion: () => true,
}));

import { LoginForm } from "@/app/login/login-form";
import { assentar, clicar, digitar, montar, submeter } from "./dom";

describe("acessibilidade do login", () => {
  it("tem um único h1 com a ação Entrar; o nome do programa não é heading", () => {
    auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    auth.getSession.mockResolvedValue({ data: { session: null } });

    const { alvo, desmontar } = montar(<LoginForm />);
    const h1s = [...alvo.querySelectorAll("h1")];
    expect(h1s).toHaveLength(1);
    expect(h1s[0].textContent).toBe("Entrar");
    expect(alvo.querySelector("h1")?.textContent).not.toContain("Programa de Mentoria Social");
    expect([...alvo.querySelectorAll("p")].some((p) => p.textContent === "Programa de Mentoria Social")).toBe(true);
    desmontar();
  });

  it("senha incorreta move o foco para o alerta", async () => {
    auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    auth.getSession.mockResolvedValue({ data: { session: null } });
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "invalid_credentials", message: "Invalid login credentials" },
    });

    const { alvo, desmontar } = montar(<LoginForm />);
    const radioSenha = alvo.querySelector<HTMLInputElement>('input[name="modo-login"][value="senha"]')!;
    act(() => clicar(radioSenha));
    digitar(alvo.querySelector<HTMLInputElement>("#email")!, "pessoa@example.org");
    digitar(alvo.querySelector<HTMLInputElement>("#senha")!, "senha-errada");

    submeter(alvo.querySelector("form")!);
    await assentar();

    const alerta = alvo.querySelector<HTMLElement>('[role="alert"]');
    expect(alerta?.textContent).toContain("E-mail ou senha incorretos");
    expect(document.activeElement).toBe(alerta);
    desmontar();
  });
});
