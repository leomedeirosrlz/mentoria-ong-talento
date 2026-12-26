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

// o que cabe numa tela bloqueada sem ser cortado pelo sistema
export const TITULO_MAX = 65;
export const CORPO_MAX = 160;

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

type NotificacaoPush = {
  id?: string | null;
  tipo: string;
  titulo: string;
  corpo?: string | null;
  href?: string | null;
};

// A tela bloqueada é vista por quem estiver perto: o push diz só o que
// aconteceu e o que fazer. Nomes e detalhes ficam no sino, depois de abrir.
const TEXTO_PUSH: Record<string, [titulo: string, corpo: string]> = {
  pedido_apoio: ["Pedido de apoio", "Toque para ver e responder."],
  apoio_jovem: ["Pedido de ajuda", "Responda em até 1 dia útil."],
  apoio_resolvido: ["Pedido atendido", "Toque para ver."],
  encontro_marcado: ["Encontro agendado", "Toque para ver o dia e a hora."],
  encontro_alterado: ["Um encontro mudou", "Toque para ver o dia e a hora."],
  encontro_desfeito: ["Encontro desmarcado", "Toque para ver."],
  avaliacao_pendente: ["Falta a sua avaliação", "Toque para contar como foi."],
  formulario_respondido: ["Resposta nova", "Chegou a resposta de um formulário."],
  terceiro_respondeu: ["Resposta nova", "Chegou uma avaliação de pessoa indicada."],
  demanda_especialista: ["Novo pedido de sessão", "Toque para ver e responder."],
  solicitacao_registrada: ["Pedido de especialista", "Há uma novidade. Toque para ver."],
  solicitacao_triagem: ["Pedido de especialista", "Um pedido espera triagem."],
  solicitacao_recusada: ["Pedido de especialista", "O pedido não foi aceito. Toque para ver."],
  solicitacao_cancelada: ["Pedido de especialista", "Há uma novidade. Toque para ver."],
  solicitacao_proposta: ["Nova proposta de horário", "Toque para ver e responder."],
  especialista_aceitou: ["Sessão com especialista confirmada", "Toque para ver o dia e a hora."],
  sugestao_especialista: ["Sugestão de especialista", "Toque para ver e confirmar."],
  devolutiva_especialista: ["Nova devolutiva", "Toque para ler."],
  trilha_encerrada: ["Mentoria com especialista encerrada", "Toque para ver."],
  trilha_prazo: ["Prazo da mentoria com especialista", "Toque para ver o que falta."],
  trilha_prazo_coord: ["Prazo de especialista vencido", "Toque para agendar o encerramento."],
  chamado_aberto: ["Chamado novo", "Toque para ver e responder."],
  chamado_reaberto: ["Chamado reaberto", "Toque para ver e responder."],
  chamado_atribuido: ["Um chamado é seu", "Toque para ver e responder."],
  chamado_mencao: ["Marcaram você num chamado", "Toque para ver."],
  chamado_resposta_autor: ["Resposta em um chamado", "Toque para ver e responder."],
  chamado_atualizacao: ["Novidade no seu pedido", "Toque para ver a resposta."],
  chamado_resolvido: ["Seu pedido foi resolvido", "Toque para ver a resposta."],
  plano_proposto: ["Plano para ficar em dia", "Toque para ver as datas."],
  plano_aceito: ["Plano para ficar em dia valendo", "Toque para ver as datas."],
  plano_contestado: ["Plano para ficar em dia", "O plano precisa de ajuste. Toque para ver."],
  plano_lembrete: ["Plano para ficar em dia", "Toque para ver a próxima data."],
  plano_intervencao: ["Sugestão da Liza", "Toque para ver."],
};

function textoPush(n: NotificacaoPush): [string, string] {
  // aviso geral e ciclo de vida da dupla têm título sem nome de ninguém
  if (n.tipo === "comunicado") return [n.titulo, n.corpo ?? ""];
  if (n.tipo === "dupla_formada" || n.tipo === "dupla_reta_final") {
    return [n.titulo, "Toque para ver os detalhes."];
  }
  if (n.tipo === "lembrete") {
    return n.href?.includes("#registrar-")
      ? ["Falta registrar um encontro", "Toque para contar como foi."]
      : ["Você tem um lembrete", "Toque para ver."];
  }
  return TEXTO_PUSH[n.tipo] ?? ["Aviso novo", "Toque para ver no painel."];
}

/** Notificação in-app (mesmas colunas do insert em `notificacoes`) → payload. */
export function montarPayloadPush(n: NotificacaoPush): PushPayload {
  const [titulo, corpo] = textoPush(n);
  return {
    title: cortar(titulo, TITULO_MAX) || "Realiza.vc",
    body: cortar(corpo, CORPO_MAX),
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
