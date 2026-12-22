import { describe, expect, it } from "vitest";
import {
  ehErroInfraSignup,
  erroOauthDeExchange,
  erroOauthDeQuery,
  GOOGLE_CANCELADO,
  GOOGLE_CONFLITO,
  GOOGLE_EXPIRADO,
  GOOGLE_FALHA,
  GOOGLE_NAO_LIBERADO,
  INSTAVEL,
  mensagemErro,
  mensagemErroOauthParam,
  mensagemMotivoParam,
  NAO_CADASTRADO,
  SESSAO_EXPIRADA,
  pedirAcessoHref,
} from "@/lib/login-erros";

// casos em tabela: [descrição, erro, modo, esperado]
const CASOS: [
  string,
  { message: string; code?: string },
  "link" | "senha",
  string,
][] = [
  [
    "credencial inválida por code",
    { code: "invalid_credentials", message: "Invalid login credentials" },
    "senha",
    "E-mail ou senha incorretos. Confira e tente de novo.",
  ],
  [
    "credencial inválida só pela mensagem",
    { message: "Invalid login credentials" },
    "senha",
    "E-mail ou senha incorretos. Confira e tente de novo.",
  ],
  [
    "e-mail não confirmado",
    { code: "email_not_confirmed", message: "Email not confirmed" },
    "senha",
    "Confirme seu e-mail antes de entrar.",
  ],
  [
    "allowlist-miss real: a frase do trigger 0045/0171",
    { message: "Este e-mail não está na lista de cadastrados do programa — fale com a coordenação." },
    "link",
    NAO_CADASTRADO,
  ],
  [
    "o 500 do signup QUANDO traz a frase do trigger embutida",
    { message: "Database error saving new user: cadastrados do programa" },
    "link",
    NAO_CADASTRADO,
  ],
  [
    "signup desligado (otp_disabled)",
    { code: "otp_disabled", message: "Signups not allowed for otp" },
    "link",
    NAO_CADASTRADO,
  ],
  [
    "500 pelado do signup = ambíguo — NÃO acusa não-cadastrado",
    { message: "Database error saving new user" },
    "link",
    INSTAVEL,
  ],
  [
    "idem no modo senha",
    { message: "Database error saving new user", code: "unexpected_failure" },
    "senha",
    INSTAVEL,
  ],
  [
    "rate limit de envio (link)",
    { code: "over_email_send_rate_limit", message: "email rate limit exceeded" },
    "link",
    "Muitos pedidos de uma vez. Tente de novo em alguns minutos.",
  ],
  [
    "rate limit de pedidos (brute-force da senha cai aqui também)",
    { code: "over_request_rate_limit", message: "Request rate limit reached" },
    "senha",
    "Muitos pedidos de uma vez. Tente de novo em alguns minutos.",
  ],
  [
    "fetch não chegou ao GoTrue (link) vira instável, não erro de e-mail",
    { message: "fetch failed" },
    "link",
    "O acesso está instável agora. Tente de novo em alguns minutos. Se persistir, fale com a coordenação.",
  ],
  [
    "fetch não chegou ao GoTrue (senha) vira instável, não erro de credencial",
    { message: "Failed to fetch" },
    "senha",
    "O acesso está instável agora. Tente de novo em alguns minutos. Se persistir, fale com a coordenação.",
  ],
  [
    "desconhecido no modo senha",
    { code: "unknown", message: "??? " },
    "senha",
    "Não foi possível entrar. Tente de novo em alguns minutos.",
  ],
];

describe("mensagemErro — tradução dos erros de login", () => {
  it.each(CASOS)("%s", (_desc, erro, modo, esperado) => {
    expect(mensagemErro(erro, modo)).toBe(esperado);
  });
});

describe("pedirAcessoHref — the real path out of NAO_CADASTRADO (REALIZA-35)", () => {
  it("mailto to coordination with a request subject", () => {
    const href = pedirAcessoHref("ana@exemplo.org");
    expect(href.startsWith("mailto:mentoria@realiza.vc?subject=")).toBe(true);
    expect(href).toContain(encodeURIComponent("Pedido de acesso à Mentoria Social"));
    // the typed e-mail already lands in the body — no retyping
    expect(href).toContain(encodeURIComponent("ana@exemplo.org"));
  });

  it("without e-mail the body leaves the field for the person to fill", () => {
    const href = pedirAcessoHref();
    expect(href.startsWith("mailto:mentoria@realiza.vc")).toBe(true);
    expect(href).toContain(encodeURIComponent("Meu e-mail é:"));
  });

  it("blank e-mail falls into the same omitted case", () => {
    expect(pedirAcessoHref("   ")).toContain(encodeURIComponent("Meu e-mail é:"));
  });
});

describe("ehErroInfraSignup — o 500 ambíguo do signup", () => {
  it("database error saving new user pelado → true", () => {
    expect(ehErroInfraSignup({ message: "Database error saving new user" })).toBe(true);
    expect(
      ehErroInfraSignup({ code: "unexpected_failure", message: "Database error saving new user" })
    ).toBe(true);
  });

  it("com a frase do trigger é allowlist-miss, não infra → false", () => {
    expect(
      ehErroInfraSignup({
        message: "Database error saving new user: cadastrados do programa",
      })
    ).toBe(false);
  });

  it("outros erros → false", () => {
    expect(ehErroInfraSignup({ message: "invalid login credentials" })).toBe(false);
    expect(ehErroInfraSignup({ code: "over_request_rate_limit", message: "x" })).toBe(false);
  });
});

describe("erroOauthDeQuery e mensagemErroOauthParam — erros do retorno OAuth", () => {
  it("mapeia cancelamento, allowlist, erro de signup e erro genérico", () => {
    expect(erroOauthDeQuery("access_denied", "User denied access")).toBe("google-cancelado");
    expect(
      erroOauthDeQuery("server_error", "Database error saving new user: cadastrados do programa")
    ).toBe("google-nao-cadastrado");
    expect(
      erroOauthDeQuery("server_error", "Database error saving new user")
    ).toBe("google-nao-liberado");
    // server_error sem a frase de database = indisponibilidade (fatia 2026-12-18)
    expect(erroOauthDeQuery("server_error", "unexpected")).toBe("google-instavel");
    expect(erroOauthDeQuery("invalid_request", "unexpected")).toBe("google");
  });

  it("traduz o parâmetro ?erro= para copy em pt-BR", () => {
    expect(mensagemErroOauthParam("google-cancelado")).toBe(GOOGLE_CANCELADO);
    expect(mensagemErroOauthParam("google-nao-cadastrado")).toBe(NAO_CADASTRADO);
    expect(mensagemErroOauthParam("google-nao-liberado")).toBe(GOOGLE_NAO_LIBERADO);
    expect(mensagemErroOauthParam("google")).toBe(GOOGLE_FALHA);
    expect(mensagemErroOauthParam("link-invalido")).toBeNull();
    expect(mensagemErroOauthParam(null)).toBeNull();
  });
});

describe("erroOauthDeQuery — strings do provedor → param → copy", () => {
  // [error, error_description, error_code, param esperado]
  const CASOS_QUERY: [string, string | null, string | null, string][] = [
    ["access_denied", "User denied access", null, "google-cancelado"],
    ["server_error", "Database error saving new user: cadastrados do programa", "unexpected_failure", "google-nao-cadastrado"],
    // GoTrue manda estes como error=access_denied + error_code — não é cancelamento
    ["access_denied", "Signups not allowed for this instance", "signup_disabled", "google-nao-cadastrado"],
    ["access_denied", "Email address already registered", "email_exists", "google-conflito"],
    ["access_denied", "Unverified email with google. Verify the email with google in order to sign in", "provider_email_needs_verification", "google-conflito"],
    ["access_denied", "User is banned", "user_banned", "google"],
    ["access_denied", "The user denied the request", "access_denied", "google-cancelado"],
    ["invalid_request", "Signups not allowed for this instance", "signup_disabled", "google-nao-cadastrado"],
    ["server_error", "Database error saving new user", "unexpected_failure", "google-nao-liberado"],
    ["server_error", "Unable to exchange external code", null, "google-instavel"],
    ["temporarily_unavailable", "try again later", null, "google-instavel"],
    ["server_error", "timeout", "request_timeout", "google-instavel"],
    ["invalid_request", "Email address already registered", "email_exists", "google-conflito"],
    ["invalid_request", "Identity is already linked to another user", "identity_already_exists", "google-conflito"],
    ["invalid_request", "User already registered", "user_already_exists", "google-conflito"],
    ["invalid_request", "Unverified email with google", "provider_email_needs_verification", "google-conflito"],
    ["invalid_request", "OAuth state has expired", "bad_oauth_state", "google-expirado"],
    ["invalid_request", "Flow state has expired", "flow_state_expired", "google-expirado"],
    ["invalid_request", "algo novo", null, "google"],
  ];

  it.each(CASOS_QUERY)("%s / %s / %s → %s", (error, desc, code, esperado) => {
    const param = erroOauthDeQuery(error, desc, code);
    expect(param).toBe(esperado);
    // todo param produzido tem copy — nenhum cai em null nem em texto cru
    const copy = mensagemErroOauthParam(param);
    expect(copy).toBeTruthy();
    expect(copy).not.toContain(desc ?? "@@");
  });

  it("o 500 pelado de signup não afirma causa (ambiguidade neutralizada)", () => {
    expect(GOOGLE_NAO_LIBERADO).not.toMatch(/está cadastrado|não está|não cadastrad/i);
    expect(GOOGLE_NAO_LIBERADO).toContain("Não foi possível concluir a entrada com o Google");
  });

  it("conflito de identidade é neutro: aponta senha/link sem confirmar conta", () => {
    expect(mensagemErroOauthParam("google-conflito")).toBe(GOOGLE_CONFLITO);
    expect(GOOGLE_CONFLITO).toMatch(/senha/);
    expect(GOOGLE_CONFLITO).toMatch(/link de acesso/);
    expect(GOOGLE_CONFLITO).not.toMatch(/já (existe|tem|está)|cadastrad|conta/i);
  });

  it("params novos têm copy própria; instável reusa INSTAVEL", () => {
    expect(mensagemErroOauthParam("google-expirado")).toBe(GOOGLE_EXPIRADO);
    expect(mensagemErroOauthParam("google-instavel")).toBe(INSTAVEL);
  });
});

describe("erroOauthDeExchange — falha do exchangeCodeForSession", () => {
  it("verifier PKCE ausente/errado e code vencido → google-expirado", () => {
    expect(
      erroOauthDeExchange({
        name: "AuthPKCECodeVerifierMissingError",
        code: "pkce_code_verifier_not_found",
        message: "PKCE code verifier not found in storage.",
      })
    ).toBe("google-expirado");
    expect(erroOauthDeExchange({ name: "AuthApiError", code: "bad_code_verifier", message: "x" })).toBe(
      "google-expirado"
    );
    expect(erroOauthDeExchange({ name: "AuthApiError", code: "flow_state_not_found", message: "invalid flow state, no valid flow state found" })).toBe(
      "google-expirado"
    );
    expect(erroOauthDeExchange({ code: "otp_expired", message: "Email link is invalid or has expired" })).toBe(
      "google-expirado"
    );
  });

  it("rede → google-instavel (retryable do SDK ou TypeError do fetch)", () => {
    expect(erroOauthDeExchange({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 })).toBe(
      "google-instavel"
    );
    expect(erroOauthDeExchange(new TypeError("Failed to fetch"))).toBe("google-instavel");
    expect(erroOauthDeExchange(new TypeError("NetworkError when attempting to fetch resource."))).toBe(
      "google-instavel"
    );
  });

  it("resto (ou nada) → google genérico", () => {
    expect(erroOauthDeExchange({ name: "AuthApiError", message: "invalid grant" })).toBe("google");
    expect(erroOauthDeExchange(null)).toBe("google");
    expect(erroOauthDeExchange("boom")).toBe("google");
  });
});

describe("mensagemMotivoParam — ?motivo= do middleware", () => {
  it("sessao → aviso de sessão expirada; resto → null", () => {
    expect(mensagemMotivoParam("sessao")).toBe(SESSAO_EXPIRADA);
    expect(SESSAO_EXPIRADA).toBe("Sua sessão expirou. Entre de novo para continuar.");
    expect(mensagemMotivoParam("outro")).toBeNull();
    expect(mensagemMotivoParam(null)).toBeNull();
  });
});
