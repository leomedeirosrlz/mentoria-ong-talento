/** Verdadeiro quando a URL do Supabase aponta para o próprio aparelho
 *  (127.0.0.1, localhost, ::1). Nesse caso o browser fala com o Supabase
 *  pelo proxy same-origin /supabase (client.ts e next.config.ts), porque o
 *  loopback do servidor não existe no aparelho de quem abre a página. */
export function urlSupabaseLoopback(url: string | undefined): boolean {
  try {
    const host = new URL(url ?? "").hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]" || host === "::1";
  } catch {
    return false;
  }
}

/** Liga o proxy same-origin: flag explícita ou URL loopback. É a mesma régua
 *  em browser, middleware e Server Components, já que as duas envs são
 *  embutidas no build. */
export function usaProxySupabase(
  flag = process.env.NEXT_PUBLIC_SUPABASE_PROXY,
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
): boolean {
  return flag === "1" || urlSupabaseLoopback(url);
}

/** Nome fixo do cookie de sessão no modo proxy local. O @supabase/ssr
 *  deriva o storageKey da URL do projeto por padrão; com o browser em
 *  /supabase e o servidor em 127.0.0.1:54321 os nomes divergiam e o
 *  middleware não enxergava a sessão. Um nome único mantém browser,
 *  middleware e Server Components na mesma chave, inclusive quando a página
 *  é aberta por localhost ou Tailscale. Precisa seguir a mesma régua do
 *  proxy: se o browser usa /supabase e o nome não é fixo, o login passa no
 *  GoTrue e o middleware devolve para /login.
 *
 *  Fora do proxy (produção) fica undefined de propósito: o default do
 *  @supabase/ssr já casa browser e servidor, e renomear invalidaria as
 *  sessões existentes sem necessidade. */
export function nomeDoCookieDeSessao(
  flag = process.env.NEXT_PUBLIC_SUPABASE_PROXY,
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string | undefined {
  return usaProxySupabase(flag, url) ? "realiza-auth" : undefined;
}

export const AUTH_COOKIE_NAME = nomeDoCookieDeSessao();
