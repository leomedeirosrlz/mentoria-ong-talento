// Tradução dos erros do fluxo de entrada (magic link + senha) pra copy da
// tela — extraído do login-form pra ser testável. Toda string retornada
// aqui aparece verbatim; preservar textos existentes é contrato (o e2e e a
// memória muscular do suporte dependem deles).

export type ModoLogin = "link" | "senha";

const NAO_CADASTRADO =
  "E-mail não cadastrado. Fale com a coordenação pra liberar seu acesso.";

const INSTAVEL =
  "O acesso está instável agora. Tente de novo em alguns minutos. Se persistir, fale com a coordenação.";

const GOOGLE_CANCELADO =
  "Entrada com Google cancelada. Tente de novo ou use seu e-mail.";

// "database error saving new user" pelado é allowlist-miss OU infra — a copy
// não afirma causa nenhuma (antes dizia "confira se está cadastrado", e a
// metade infra culpava a pessoa)
const GOOGLE_NAO_LIBERADO =
  "Não foi possível concluir a entrada com o Google. Confira seu e-mail cadastrado ou fale com a coordenação.";

const GOOGLE_FALHA =
  "Não foi possível entrar com o Google. Tente de novo ou use seu e-mail.";

const GOOGLE_EXPIRADO =
  "O acesso pelo Google expirou ou já foi usado. Tente entrar de novo.";

// conflito de identidade (mesmo e-mail já entra por senha/link): NUNCA dizer
// que a conta existe — só aponta os outros caminhos, que valem pra qualquer um
const GOOGLE_CONFLITO =
  "Não foi possível entrar com o Google. Tente entrar com seu e-mail e senha, ou pelo link de acesso.";

const SESSAO_EXPIRADA = "Sua sessão expirou. Entre de novo para continuar.";

export type ErroOauthParam =
  | "google-cancelado"
  | "google-nao-cadastrado"
  | "google-nao-liberado"
  | "google-expirado"
  | "google-instavel"
  | "google-conflito"
  | "google";

// error_code do GoTrue (auth-js 2.116 `ErrorCode`) + o code próprio do
// client pro verifier ausente — fluxo PKCE vencido, usado ou de outro navegador
const CODIGOS_EXPIRADO = [
  "bad_code_verifier",
  "pkce_code_verifier_not_found",
  "code verifier",
  "flow_state_expired",
  "flow_state_not_found",
  "invalid flow state",
  "otp_expired",
  "bad_oauth_state",
  "bad_oauth_callback",
];

// mesmo e-mail com outro provedor/identidade já vinculada
const CODIGOS_CONFLITO = [
  "email_exists",
  "identity_already_exists",
  "user_already_exists",
  "identity is already linked",
  "provider_email_needs_verification",
  "manual_linking_disabled",
];

// indisponibilidade do provedor/GoTrue: OAuth2 `server_error` e
// `temporarily_unavailable`, timeouts e hooks do GoTrue
const CODIGOS_INSTAVEL = [
  "server_error",
  "temporarily_unavailable",
  "request_timeout",
  "hook_timeout",
  "hook_timeout_after_retry",
];

function contemAlgum(texto: string, lista: string[]): boolean {
  return lista.some((s) => texto.includes(s));
}

/** Traduz parâmetros de erro devolvidos pelo Supabase/Google no redirect OAuth
 *  para um código curto de `?erro=` no `/login`. Ordem importa: allowlist e o
 *  500 de signup vêm antes do `server_error` genérico (o GoTrue devolve os
 *  dois com error=server_error). */
export function erroOauthDeQuery(
  error?: string | null,
  errorDescription?: string | null,
  errorCode?: string | null
): ErroOauthParam {
  const err = (error ?? "").toLowerCase();
  const codigo = (errorCode ?? "").toLowerCase();
  const texto = `${err} ${codigo} ${(errorDescription ?? "").toLowerCase()}`;
  // o GoTrue (internal/api/external.go, getErrorQueryString) também manda
  // error=access_denied com error_code pra signup_disabled, user_banned,
  // provider_email_needs_verification e email_exists — só a recusa da
  // própria pessoa na tela do Google chega SEM error_code (OAuthError)
  if (err === "access_denied" && (!codigo || codigo === "access_denied")) {
    return "google-cancelado";
  }
  if (
    texto.includes("cadastrados do programa") ||
    texto.includes("signup_disabled") ||
    texto.includes("signups not allowed") ||
    texto.includes("otp_disabled")
  ) {
    return "google-nao-cadastrado";
  }
  if (texto.includes("database error saving new user")) {
    return "google-nao-liberado";
  }
  if (contemAlgum(texto, CODIGOS_CONFLITO)) return "google-conflito";
  if (contemAlgum(texto, CODIGOS_EXPIRADO)) return "google-expirado";
  if (contemAlgum(texto, CODIGOS_INSTAVEL)) return "google-instavel";
  return "google";
}

/** Erro do `exchangeCodeForSession` no retorno OAuth (devolvido em `error`
 *  ou lançado) → `?erro=`. Rede: `AuthRetryableFetchError` (status 0/5xx)
 *  ou TypeError "Failed to fetch"; expirado: verifier/flow state/code. */
export function erroOauthDeExchange(e: unknown): ErroOauthParam {
  if (!e || typeof e !== "object") return "google";
  const { name, code, message } = e as { name?: unknown; code?: unknown; message?: unknown };
  const texto = `${typeof name === "string" ? name : ""} ${typeof code === "string" ? code : ""} ${
    typeof message === "string" ? message : ""
  }`.toLowerCase();
  if (
    texto.includes("authretryablefetcherror") ||
    texto.includes("failed to fetch") ||
    texto.includes("fetch failed") ||
    texto.includes("networkerror") ||
    texto.includes("network error") ||
    texto.includes("load failed")
  ) {
    return "google-instavel";
  }
  if (contemAlgum(texto, CODIGOS_EXPIRADO)) return "google-expirado";
  return "google";
}

/** Traduz `?erro=google*` na URL de `/login` para mensagem legível em pt-BR. */
export function mensagemErroOauthParam(erroParam: string | null): string | null {
  if (erroParam === "google-cancelado") return GOOGLE_CANCELADO;
  if (erroParam === "google-nao-cadastrado") return NAO_CADASTRADO;
  if (erroParam === "google-nao-liberado") return GOOGLE_NAO_LIBERADO;
  if (erroParam === "google-expirado") return GOOGLE_EXPIRADO;
  if (erroParam === "google-instavel") return INSTAVEL;
  if (erroParam === "google-conflito") return GOOGLE_CONFLITO;
  if (erroParam === "google") return GOOGLE_FALHA;
  return null;
}

/** `?motivo=` que o middleware manda pro `/login` (sessão ilegível pós-deploy
 *  limpa os cookies e redireciona) → aviso legível. */
export function mensagemMotivoParam(motivo: string | null): string | null {
  if (motivo === "sessao") return SESSAO_EXPIRADA;
  return null;
}

/** "Pedir acesso" path when the email is not on the allowlist: the real
 *  channel today is the coordination mailbox (same one SiteFooter shows).
 *  With the typed address the body ships pre-filled; without it (blocked
 *  account screens) the body leaves a blank for the person to fill in. */
export function pedirAcessoHref(email?: string): string {
  const corpo = email?.trim()
    ? `Olá! Quero pedir acesso à plataforma com este e-mail: ${email.trim()}.`
    : "Olá! Quero pedir acesso à plataforma. Meu e-mail é:";
  return `mailto:mentoria@realiza.vc?subject=${encodeURIComponent("Pedido de acesso à Mentoria Social")}&body=${encodeURIComponent(corpo)}`;
}

function textoDe(error: { message: string; code?: string }): string {
  return `${error.code ?? ""} ${error.message}`.toLowerCase();
}

/** "database error saving new user" SEM a frase do trigger de allowlist —
 *  o 500 genérico do GoTrue cobre allowlist-miss E falha de infra (SMTP,
 *  pooler, trigger quebrado). Quem precisa distinguir os dois consulta
 *  email_liberado() no caller; este predicado marca o caso ambíguo. */
export function ehErroInfraSignup(error: { message: string; code?: string }): boolean {
  const texto = textoDe(error);
  return (
    texto.includes("database error saving new user") &&
    !texto.includes("cadastrados do programa")
  );
}

export function mensagemErro(
  error: { message: string; code?: string },
  modo: ModoLogin
): string {
  const texto = textoDe(error);
  if (texto.includes("invalid_credentials") || texto.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira e tente de novo.";
  }
  if (texto.includes("email_not_confirmed") || texto.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar.";
  }
  // pausa de envio/pedidos do GoTrue (429): honesto dizer que é temporário —
  // o erro não é do e-mail digitado. Vale pros dois modos: o brute-force do
  // login por senha bate no mesmo limite
  if (
    texto.includes("over_email_send_rate_limit") ||
    texto.includes("over_request_rate_limit")
  ) {
    return "Muitos pedidos de uma vez. Tente de novo em alguns minutos.";
  }
  // e-mail fora da allowlist: só a frase real do trigger 0045/0171
  // ("cadastrados do programa") prova allowlist-miss; otp_disabled cobre
  // signup desligado no painel
  if (
    texto.includes("otp_disabled") ||
    texto.includes("signups not allowed") ||
    texto.includes("cadastrados do programa")
  ) {
    return NAO_CADASTRADO;
  }
  // o 500 pelado do signup NÃO é "não cadastrado": metade dos casos era
  // infra e a pessoa cadastrada ouvia que não existia — culpa invertida
  if (texto.includes("database error saving new user")) {
    return INSTAVEL;
  }
  // fetch nem chegou ao GoTrue (rede/CORS/proxy): não é credencial errada
  // nem e-mail inválido — texto honesto de instabilidade, sem mascarar
  if (
    texto.includes("failed to fetch") ||
    texto.includes("fetch failed") ||
    texto.includes("fetcherror") ||
    texto.includes("network")
  ) {
    return INSTAVEL;
  }
  return modo === "link"
    ? "Não foi possível enviar o link. Confira o e-mail ou tente de novo em alguns minutos."
    : "Não foi possível entrar. Tente de novo em alguns minutos.";
}

export {
  NAO_CADASTRADO,
  INSTAVEL,
  GOOGLE_CANCELADO,
  GOOGLE_NAO_LIBERADO,
  GOOGLE_FALHA,
  GOOGLE_EXPIRADO,
  GOOGLE_CONFLITO,
  SESSAO_EXPIRADA,
};
