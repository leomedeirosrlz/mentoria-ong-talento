// Texto ⇄ html do documento, sem o zod do schema: quem só precisa disto no
// navegador importa daqui.

/** Escapa texto puro pros campos html do documento (gerado ou editado). */
export function escapeDocHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** html do documento → texto puro (edição nos textareas do rascunho):
 *  tira as tags da whitelist, vira <br> em quebra de linha e desescapa. */
export function htmlParaTexto(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}
