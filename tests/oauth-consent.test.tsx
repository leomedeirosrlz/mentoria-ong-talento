// @vitest-environment jsdom

// Consentimento OAuth do MCP (/oauth/consent) — o contrato travado:
//   · sem sessão → /login com o next completo (authorization_id
//     preservado pro retorno pós-login), sem consultar o AS;
//   · já consentido → redirect_url direto pro cliente, sem tela;
//   · erro de aprovar/negar → mensagem na tela, sem redirect.
// O Supabase Auth é mockado na fronteira (createAuthClient, o client
// nunca-demo) — nada aqui chama rede. DOM mínimo via tests/dom.ts.
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  replace: vi.fn(),
  auth: {
    getSession: vi.fn(),
    oauth: {
      getAuthorizationDetails: vi.fn(),
      approveAuthorization: vi.fn(),
      denyAuthorization: vi.fn(),
    },
  },
}));

vi.mock("@/lib/supabase/client", () => ({
  createAuthClient: () => ({ auth: m.auth }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: m.replace }),
  useSearchParams: () => new URLSearchParams("authorization_id=auth-1"),
}));

import { ConsentForm } from "@/app/oauth/consent/consent-form";
import { assentar, clicar, montar } from "./dom";

const DETALHES = {
  authorization_id: "auth-1",
  redirect_uri: "https://client.example/cb",
  client: { id: "c1", name: "Claude", uri: "", logo_uri: "" },
  user: { id: "u1", email: "pessoa@realiza.vc" },
  scope: "openid profile",
};

const URL_CLIENTE = "https://client.example/cb?code=abc&state=x";

function logado() {
  m.auth.getSession.mockResolvedValue({
    data: { session: { access_token: "tok" } },
    error: null,
  });
}

function botao(alvo: HTMLElement, texto: string) {
  const achado = [...alvo.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(texto)
  );
  if (!achado) throw new Error(`botão "${texto}" não achado`);
  return achado;
}

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(window, "location", {
    value: { href: "http://app.test/oauth/consent?authorization_id=auth-1" },
    configurable: true,
  });
});

describe("ConsentForm", () => {
  it("sem sessão manda pro /login preservando o next com authorization_id — e não consulta o AS", async () => {
    m.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    const { desmontar } = montar(<ConsentForm />);
    await assentar();
    expect(m.replace).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent("/oauth/consent?authorization_id=auth-1")}`
    );
    expect(m.auth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();
    desmontar();
  });

  it("já consentido segue o redirect_url do AS direto, sem tela de consentimento", async () => {
    logado();
    m.auth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: URL_CLIENTE },
      error: null,
    });
    const { alvo, desmontar } = montar(<ConsentForm />);
    await assentar();
    expect(window.location.href).toBe(URL_CLIENTE);
    expect(alvo.textContent).not.toContain("Autorizar acesso");
    desmontar();
  });

  it("mostra cliente, conta e escopo quando o consentimento é necessário", async () => {
    logado();
    m.auth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETALHES,
      error: null,
    });
    const { alvo, desmontar } = montar(<ConsentForm />);
    await assentar();
    expect(alvo.textContent).toContain("Autorizar acesso ao Claude?");
    expect(alvo.textContent).toContain("pessoa@realiza.vc");
    expect(alvo.textContent).toContain("openid profile");
    desmontar();
  });

  it("aprovar com sucesso segue o redirect_url devolvido pelo AS", async () => {
    logado();
    m.auth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETALHES,
      error: null,
    });
    m.auth.oauth.approveAuthorization.mockResolvedValue({
      data: { redirect_url: URL_CLIENTE },
      error: null,
    });
    const { alvo, desmontar } = montar(<ConsentForm />);
    await assentar();
    await act(async () => clicar(botao(alvo, "Autorizar")));
    await assentar();
    expect(m.auth.oauth.approveAuthorization).toHaveBeenCalledWith(
      "auth-1",
      { skipBrowserRedirect: true }
    );
    expect(window.location.href).toBe(URL_CLIENTE);
    desmontar();
  });

  it("erro ao aprovar mostra a mensagem e não redireciona", async () => {
    logado();
    m.auth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETALHES,
      error: null,
    });
    m.auth.oauth.approveAuthorization.mockResolvedValue({
      data: null,
      error: new Error("AS fora do ar"),
    });
    const { alvo, desmontar } = montar(<ConsentForm />);
    await assentar();
    await act(async () => clicar(botao(alvo, "Autorizar")));
    await assentar();
    expect(alvo.textContent).toContain("Não consegui autorizar o acesso");
    expect(window.location.href).not.toBe(URL_CLIENTE);
    desmontar();
  });

  it("erro ao negar mostra a mensagem e não redireciona", async () => {
    logado();
    m.auth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETALHES,
      error: null,
    });
    m.auth.oauth.denyAuthorization.mockResolvedValue({
      data: null,
      error: new Error("AS fora do ar"),
    });
    const { alvo, desmontar } = montar(<ConsentForm />);
    await assentar();
    await act(async () => clicar(botao(alvo, "Negar")));
    await assentar();
    expect(m.auth.oauth.denyAuthorization).toHaveBeenCalledWith("auth-1", {
      skipBrowserRedirect: true,
    });
    expect(alvo.textContent).toContain("Não consegui registrar a recusa");
    expect(window.location.href).not.toBe(URL_CLIENTE);
    desmontar();
  });
});
