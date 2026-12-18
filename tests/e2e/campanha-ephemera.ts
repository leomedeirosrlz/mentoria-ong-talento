// Guarda do bootstrap da campanha-smoke: só o banco local EFÊMERO pode
// ter campanha ativa desativada pela fixture. Hostname local sozinho não
// basta — o stack persistente realiza.vc também é localhost (API em
// 54321) e tem campanha real lá. O efêmero realiza-e2e usa a porta de API
// do supabase/config.toml ([api] port = 55321; docs/convencoes/ci-e2e.md).
export function baseEphemeraLocal(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl);
    const hostLocal =
      url.hostname === "127.0.0.1" ||
      url.hostname === "localhost" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1";
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      hostLocal &&
      url.port === "55321"
    );
  } catch {
    return false;
  }
}
