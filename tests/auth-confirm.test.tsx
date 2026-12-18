// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const auth = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
}));

const serverMock = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: vi.fn() }),
  redirect: nav.redirect,
}));

vi.mock("@/lib/supabase/client", () => ({
  createAuthClient: () => ({ auth }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClientDescartavel: async () => ({
    auth,
    rpc: serverMock.rpc,
  }),
}));

import ConfirmPage from "@/app/auth/confirm/page";
import { ConfirmarAqui } from "@/app/auth/confirm/confirmar";
import { act } from "react";
import { assentar, botao, clicar, montar } from "./dom";

beforeEach(() => {
  vi.clearAllMocks();
  document.cookie = "ultimo_metodo_login=; Path=/; Max-Age=0";
});

describe("ConfirmPage (/auth/confirm)", () => {
  it("redireciona erros OAuth de volta ao /login preservando next seguro", async () => {
    await expect(
      ConfirmPage({
        searchParams: Promise.resolve({
          error: "access_denied",
          error_description: "User denied access",
          next: "/duplas/abc",
        }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?erro=google-cancelado&next=%2Fduplas%2Fabc");
  });

  it("redireciona allowlist-miss OAuth para google-nao-cadastrado", async () => {
    await expect(
      ConfirmPage({
        searchParams: Promise.resolve({
          error: "server_error",
          error_description: "Database error saving new user: cadastrados do programa",
          next: "//evil.com",
        }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?erro=google-nao-cadastrado&next=%2F");
  });

  it("passa origemOauth=true quando vem ?origem=oauth&code=...", async () => {
    const el = await ConfirmPage({
      searchParams: Promise.resolve({
        code: "pkce-code-1",
        origem: "oauth",
        next: "/agenda",
      }),
    });
    expect(el.props).toMatchObject({
      code: "pkce-code-1",
      next: "/agenda",
      origemOauth: true,
    });
  });

  it("origem=oauth sem code e sem error → ?erro=google-expirado (não o painel de link)", async () => {
    await expect(
      ConfirmPage({
        searchParams: Promise.resolve({ origem: "oauth", next: "/agenda" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?erro=google-expirado&next=%2Fagenda");
  });

  it("origem=oauth com ?h= colado: trata como OAuth antes do ramo h (não queima nonce)", async () => {
    await expect(
      ConfirmPage({
        searchParams: Promise.resolve({
          h: "nonce-x",
          origem: "oauth",
          error: "server_error",
          error_description: "Database error saving new user",
          next: "/agenda",
        }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?erro=google-nao-liberado&next=%2Fagenda");
    expect(serverMock.rpc).not.toHaveBeenCalled();
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("access_denied com error_code=signup_disabled não vira 'cancelado'", async () => {
    await expect(
      ConfirmPage({
        searchParams: Promise.resolve({
          origem: "oauth",
          error: "access_denied",
          error_code: "signup_disabled",
          error_description: "Signups not allowed for this instance",
          next: "/agenda",
        }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/login?erro=google-nao-cadastrado&next=%2Fagenda");
  });

  it("sem origem=oauth mantém origemOauth=false (exige gesto explícito)", async () => {
    const el = await ConfirmPage({
      searchParams: Promise.resolve({
        code: "pkce-code-2",
        next: "/agenda",
      }),
    });
    expect(el.props).toMatchObject({
      code: "pkce-code-2",
      next: "/agenda",
      origemOauth: false,
    });
  });
});

describe("ConfirmarAqui — retorno OAuth PKCE", () => {
  it("troca o code automaticamente uma vez e navega para next", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "u1", user_metadata: {} } } },
      error: null,
    });

    const { alvo, desmontar } = montar(
      <ConfirmarAqui
        code="oauth-code-1"
        tokenHash={null}
        type={null}
        next="/duplas/123"
        origemOauth
      />
    );
    expect(alvo.textContent).toContain("Entrando com Google");
    await assentar();

    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("oauth-code-1");
    expect(nav.replace).toHaveBeenCalledWith("/duplas/123");
    desmontar();
  });

  it("redireciona para /login?erro=google quando exchangeCodeForSession falha sem causa conhecida", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: { message: "invalid grant" },
    });

    const { desmontar } = montar(
      <ConfirmarAqui
        code="oauth-code-invalido"
        tokenHash={null}
        type={null}
        next="/duplas/123"
        origemOauth
      />
    );
    await assentar();

    expect(nav.replace).toHaveBeenCalledWith("/login?erro=google&next=%2Fduplas%2F123");
    desmontar();
  });

  it("exceção de rede no exchange → ?erro=google-instavel (não o genérico)", async () => {
    auth.exchangeCodeForSession.mockRejectedValue(new TypeError("Failed to fetch"));

    const { desmontar } = montar(
      <ConfirmarAqui
        code="oauth-code-erro"
        tokenHash={null}
        type={null}
        next="/duplas/123"
        origemOauth
      />
    );
    await assentar();

    expect(nav.replace).toHaveBeenCalledWith("/login?erro=google-instavel&next=%2Fduplas%2F123");
    expect(document.cookie).not.toContain("ultimo_metodo_login=");
    desmontar();
  });

  it("erro retryable do SDK (status 0) devolvido em error → ?erro=google-instavel", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: { name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 },
    });

    const { desmontar } = montar(
      <ConfirmarAqui code="c" tokenHash={null} type={null} next="/agenda" origemOauth />
    );
    await assentar();

    expect(nav.replace).toHaveBeenCalledWith("/login?erro=google-instavel&next=%2Fagenda");
    desmontar();
  });

  it("verifier PKCE ausente/code vencido → ?erro=google-expirado", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: {
        name: "AuthPKCECodeVerifierMissingError",
        code: "pkce_code_verifier_not_found",
        message: "PKCE code verifier not found in storage.",
      },
    });

    const { desmontar } = montar(
      <ConfirmarAqui code="c" tokenHash={null} type={null} next="/agenda" origemOauth />
    );
    await assentar();

    expect(nav.replace).toHaveBeenCalledWith("/login?erro=google-expirado&next=%2Fagenda");
    expect(document.cookie).not.toContain("ultimo_metodo_login=");
    desmontar();
  });

  it("exchange ok grava o selo ultimo_metodo_login=google (só o método)", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "u1", email: "x@y.z", user_metadata: {} } } },
      error: null,
    });

    const { desmontar } = montar(
      <ConfirmarAqui code="c" tokenHash={null} type={null} next="/agenda" origemOauth />
    );
    await assentar();

    expect(document.cookie).toContain("ultimo_metodo_login=google");
    expect(document.cookie).not.toContain("x@y.z");
    desmontar();
  });

  it("gesto do magic link ok (sem origemOauth) grava ultimo_metodo_login=link", async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { session: { user: { id: "u1", user_metadata: { senha_em: "x" } } } },
      error: null,
    });
    const { alvo, desmontar } = montar(
      <ConfirmarAqui code={null} tokenHash="th" type="magiclink" next="/agenda" />
    );
    act(() => clicar(botao(alvo, "Entrar neste navegador")));
    await assentar();

    expect(nav.replace).toHaveBeenCalledWith("/agenda");
    expect(document.cookie).toContain("ultimo_metodo_login=link");
    desmontar();
  });

  it("sem origemOauth não troca o code no mount e mostra o gesto explícito", async () => {
    const { alvo, desmontar } = montar(
      <ConfirmarAqui
        code="legado-code"
        tokenHash={null}
        type={null}
        next="/"
        origemOauth={false}
      />
    );
    await assentar();

    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(alvo.textContent).toContain("Entrar neste navegador?");
    desmontar();
  });
});
