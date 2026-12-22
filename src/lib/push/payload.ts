// Payload do Web Push — isomórfico (sem web-push nem next/*): o servidor
// monta, o service worker (public/sw.js) lê. O provedor de push limita o
// corpo cifrado a ~4 KB, então título e texto são cortados aqui.

export type PushPayload = {
  title: string;
  body: string;
  /** caminho interno ("/duplas/…"); qualquer outra coisa vira "/" */
  url: string;
  /** agrupa no SO: o mesmo aviso reenviado substitui o anterior */
  tag: string;
};

export const TITULO_MAX = 120;
export const CORPO_MAX = 240;

function cortar(texto: string, max: number): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  return limpo.length > max ? `${limpo.slice(0, max - 1).trimEnd()}…` : limpo;
}

/** Só "/caminho" do próprio app — "//host", "/\host", URL absoluta e
 *  caractere de controle caem pra raiz (o clique nunca sai da origem). */
export function urlInternaPush(href: string | null | undefined): string {
  if (!href || /[\x00-\x1f\x7f]/.test(href)) return "/";
  return /^\/(?![/\\])/.test(href) ? href : "/";
}

/** Notificação in-app (mesmas colunas do insert em `notificacoes`) → payload. */
export function montarPayloadPush(n: {
  id?: string | null;
  tipo: string;
  titulo: string;
  corpo?: string | null;
  href?: string | null;
}): PushPayload {
  return {
    title: cortar(n.titulo, TITULO_MAX) || "Realiza.vc",
    body: n.corpo ? cortar(n.corpo, CORPO_MAX) : "",
    url: urlInternaPush(n.href),
    tag: n.id ? `notif-${n.id}` : `notif-${n.tipo}`,
  };
}

/** Chave pública VAPID (base64url) → bytes do `applicationServerKey`. */
export function chaveVapidParaBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bruto.length));
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
  return bytes;
}

/** Corpo aceito pela rota de inscrição — o `toJSON()` da PushSubscription. */
export type InscricaoPush = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** Valida o JSON da inscrição: endpoint https e chaves base64url com
 *  tamanho de chave real (p256dh = ponto P-256 de 65 bytes, auth = 16). */
export function validarInscricao(v: unknown): InscricaoPush | null {
  if (!v || typeof v !== "object") return null;
  const { endpoint, keys } = v as { endpoint?: unknown; keys?: unknown };
  if (typeof endpoint !== "string" || endpoint.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!keys || typeof keys !== "object") return null;
  const { p256dh, auth } = keys as { p256dh?: unknown; auth?: unknown };
  if (typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!BASE64URL.test(p256dh) || !BASE64URL.test(auth)) return null;
  if (p256dh.length < 80 || p256dh.length > 100) return null;
  if (auth.length < 16 || auth.length > 32) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/** Cookie com o id da linha deste navegador: o signOut apaga a linha, pra
 *  que avisos da conta não continuem chegando num aparelho compartilhado
 *  depois de sair. Só o id (uuid), nada da pessoa. */
export const COOKIE_PUSH = "push_inscricao";

// rótulo grosseiro do aparelho (minimização: não guarda o user-agent cru)
export function rotuloAparelho(ua: string | null): string | null {
  if (!ua) return null;
  const navegador = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Outro";
  const sistema = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Outro";
  return `${navegador} · ${sistema}`;
}
