// Selo "Usado por último" do /login — lembra SÓ o método da última entrada
// bem-sucedida neste aparelho (google | senha | link). Nada de e-mail,
// token, id ou horário: aparelho compartilhado (sala, ONG) não pode
// identificar a pessoa. Preferência de UI no molde do tema.ts, por isso
// legível no client (sem HttpOnly). O nome fica fora dos prefixos que o
// logout varre (sb-*, demo_*): sair da conta não apaga a dica — não incluir
// este nome em lista de limpeza nenhuma sem decisão explícita.

export type MetodoLogin = "google" | "senha" | "link";

export const ULTIMO_METODO_COOKIE = "ultimo_metodo_login";

/** 1 ano, igual tema/turma. */
export const ULTIMO_METODO_MAX_AGE = 31536000;

export const SELO_ULTIMO = "Usado por último";

/** Valor do cookie → método. Fora do enum (inclusive formato futuro tipo
 *  "google:123") é tratado como ausente: sem selo. */
export function metodoValido(v: string | null | undefined): MetodoLogin | null {
  return v === "google" || v === "senha" || v === "link" ? v : null;
}

/** Lê o método de uma string `document.cookie` ("a=1; b=2"). */
export function metodoDoCookie(cookie: string | null | undefined): MetodoLogin | null {
  if (!cookie) return null;
  const par = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${ULTIMO_METODO_COOKIE}=`));
  if (!par) return null;
  let valor = par.slice(ULTIMO_METODO_COOKIE.length + 1);
  try {
    valor = decodeURIComponent(valor);
  } catch {
    return null;
  }
  return metodoValido(valor);
}

/** Linha `document.cookie` pra gravar o método. Secure só em https — o dev
 *  local em http continua gravando. */
export function serializarUltimoMetodo(metodo: MetodoLogin, https: boolean): string {
  return `${ULTIMO_METODO_COOKIE}=${metodo}; path=/; max-age=${ULTIMO_METODO_MAX_AGE}; samesite=lax${
    https ? "; secure" : ""
  }`;
}

export function lerUltimoMetodoClient(): MetodoLogin | null {
  if (typeof document === "undefined") return null;
  return metodoDoCookie(document.cookie);
}

/** Grava o método — SÓ nos pontos de sucesso real: exchange OAuth com
 *  sessão (confirmar.tsx), signInWithPassword sem erro e entrar() da aba
 *  que pediu o link (login-form.tsx), gesto explícito do link
 *  (confirmar.tsx). Nunca no clique nem no envio do link. */
export function gravarUltimoMetodoClient(metodo: MetodoLogin): void {
  if (typeof document === "undefined") return;
  document.cookie = serializarUltimoMetodo(metodo, location.protocol === "https:");
}
