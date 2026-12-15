import { describe, expect, it } from "vitest";
import {
  ehErroInfraSignup,
  erroOauthDeQuery,
  GOOGLE_CANCELADO,
  GOOGLE_FALHA,
  GOOGLE_NAO_LIBERADO,
  INSTAVEL,
  mensagemErro,
  mensagemErroOauthParam,
  NAO_CADASTRADO,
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
    expect(erroOauthDeQuery("server_error", "unexpected")).toBe("google");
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
