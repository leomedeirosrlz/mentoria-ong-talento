// Lado do navegador do Web Push. A permissão só é pedida dentro do clique
// em "Ativar" (nunca no load) e o service worker só é registrado depois
// que ela é concedida.

import { chaveVapidParaBytes } from "./payload";

export type EstadoPush = "sem-suporte" | "negada" | "inscrita" | "disponivel";

const SW_URL = "/sw.js";
const ROTA = "/api/push/inscricao";

function chavePublica(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

export function suportaPush(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    !!chavePublica()
  );
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Estado pra UI. "inscrita" exige a linha no servidor PARA ESTA CONTA —
 *  inscrição do navegador sem linha (outra conta saiu daqui) conta como
 *  disponível, e só um clique explícito religa. */
export async function estadoPush(): Promise<EstadoPush> {
  if (!suportaPush()) return "sem-suporte";
  if (Notification.permission === "denied") return "negada";
  if (Notification.permission !== "granted") return "disponivel";
  const sub = await inscricaoAtual();
  if (!sub) return "disponivel";
  try {
    const r = await fetch(`${ROTA}?endpoint=${encodeURIComponent(sub.endpoint)}`, {
      cache: "no-store",
    });
    if (!r.ok) return "disponivel";
    const { inscrita } = (await r.json()) as { inscrita?: boolean };
    return inscrita ? "inscrita" : "disponivel";
  } catch {
    return "disponivel";
  }
}

/** Chamar SÓ no handler do clique. Devolve o estado final. */
export async function ativarPush(): Promise<EstadoPush> {
  if (!suportaPush()) return "sem-suporte";
  const permissao = await Notification.requestPermission();
  if (permissao === "denied") return "negada";
  if (permissao !== "granted") return "disponivel";
  const reg = await navigator.serviceWorker.register(SW_URL, {
    scope: "/",
    updateViaCache: "none",
  });
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chaveVapidParaBytes(chavePublica()!),
    }));
  const r = await fetch(ROTA, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!r.ok) {
    const { error } = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? "Não foi possível ativar os avisos agora.");
  }
  return "inscrita";
}

/** Tira a linha do servidor e cancela a inscrição deste navegador. */
export async function desativarPush(): Promise<EstadoPush> {
  if (!suportaPush()) return "sem-suporte";
  const sub = await inscricaoAtual();
  if (sub) {
    const r = await fetch(ROTA, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    if (!r.ok && r.status !== 404) {
      throw new Error("Não foi possível desativar os avisos agora.");
    }
    await sub.unsubscribe();
  }
  return "disponivel";
}
