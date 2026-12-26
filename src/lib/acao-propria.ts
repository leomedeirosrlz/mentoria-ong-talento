// A conquista só abre sozinha logo depois de algo que a própria pessoa fez.
// Mudança de props não prova isso, então a ação deixa uma marca curta.

const CHAVE = "realiza:acao-propria";
const VALIDADE_MS = 2 * 60_000;

/** Chame quando uma action da própria pessoa der certo. */
export function marcaAcaoPropria() {
  try {
    sessionStorage.setItem(CHAVE, String(Date.now()));
  } catch {
    // sem armazenamento a conquista espera o toque
  }
}

/** Vale uma vez: quem consome decide se abre. */
export function consomeAcaoPropria(): boolean {
  try {
    const quando = Number(sessionStorage.getItem(CHAVE));
    sessionStorage.removeItem(CHAVE);
    return quando > 0 && Date.now() - quando < VALIDADE_MS;
  } catch {
    return false;
  }
}
