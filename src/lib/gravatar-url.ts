// Só servidor: fora de lib/avatar, que o navegador carrega, pra o node:crypto
// não virar polyfill no bundle.
import { createHash } from "node:crypto";

/** MD5 do e-mail normalizado — a chave do Gravatar (e do nosso cache de
 *  existência em lib/gravatar). */
export function gravatarHash(email: string): string {
  return createHash("md5").update(email.trim().toLowerCase()).digest("hex");
}

/** Fallback do e-mail — d=404 devolve nada quando não existe, o <Avatar>
 *  cai pra iniciais no onError. Server-only (md5 via node:crypto). */
export function gravatarUrl(email: string, size = 128): string {
  return `https://www.gravatar.com/avatar/${gravatarHash(email)}?s=${size}&d=404`;
}
