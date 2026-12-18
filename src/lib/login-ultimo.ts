// Selo "Usado por último" do /login — lembra SÓ o método da última entrada
// bem-sucedida neste navegador (google | senha | link). Nada de e-mail,
// token ou id: é preferência de UI, como o cookie de tema (tema.ts), e por
// isso é legível no client de propósito. Não começa com "sb-" — o
// middleware só varre os cookies de sessão do Supabase — e o signOut não
// mexe nele: sair da conta não apaga a dica de como entrar.

export type MetodoLogin = "google" | "senha" | "link";

export const LOGIN_ULTIMO_COOKIE = "login_ultimo";

/** 180 dias, em segundos. */
export const LOGIN_ULTIMO_MAX_AGE = 60 * 60 * 24 * 180;

export const SELO_ULTIMO = "Usado por último";

/** Valor do cookie → método. Qualquer coisa fora do enum vira null (sem selo). */
export function metodoLoginValido(v: string | null | undefined): MetodoLogin | null {
  return v === "google" || v === "senha" || v === "link" ? v : null;
}

/** Lê o método de uma string `document.cookie` ("a=1; b=2"). */
export function metodoDoCookie(cookie: string | null | undefined): MetodoLogin | null {
  if (!cookie) return null;
  const par = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${LOGIN_ULTIMO_COOKIE}=`));
  if (!par) return null;
  let valor = par.slice(LOGIN_ULTIMO_COOKIE.length + 1);
  try {
    valor = decodeURIComponent(valor);
  } catch {
    return null;
  }
  return metodoLoginValido(valor);
}

/** Linha `document.cookie` pra gravar o método. Secure só em https — o dev
 *  local em http continua gravando. */
export function serializarCookieUltimo(metodo: MetodoLogin, https: boolean): string {
  return `${LOGIN_ULTIMO_COOKIE}=${metodo}; Path=/; Max-Age=${LOGIN_ULTIMO_MAX_AGE}; SameSite=Lax${
    https ? "; Secure" : ""
  }`;
}

export function lerUltimoMetodoClient(): MetodoLogin | null {
  if (typeof document === "undefined") return null;
  return metodoDoCookie(document.cookie);
}

/** Grava o método — chamar SÓ depois de uma entrada que deu certo. */
export function gravarUltimoMetodoClient(metodo: MetodoLogin): void {
  if (typeof document === "undefined") return;
  document.cookie = serializarCookieUltimo(metodo, location.protocol === "https:");
}
