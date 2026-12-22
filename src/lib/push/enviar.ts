import { sendNotification, WebPushError } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { montarPayloadPush, type PushPayload } from "./payload";

// Envio do Web Push — SERVER ONLY (lê VAPID_PRIVATE_KEY e usa service role:
// a RLS de push_subscriptions só deixa cada pessoa ver as próprias linhas, e
// quem notifica é sempre outra pessoa). Nunca lança: push é complemento do
// sininho, e falha aqui não pode derrubar a ação que criou a notificação.

type Vapid = { subject: string; publicKey: string; privateKey: string };

/** Par VAPID do ambiente; sem par completo o push fica desligado (null). */
export function vapidDoAmbiente(env: NodeJS.ProcessEnv = process.env): Vapid | null {
  const publicKey = env.VAPID_PUBLIC_KEY || env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    subject: env.VAPID_SUBJECT || "mailto:mentoria@realiza.vc",
    publicKey,
    privateKey,
  };
}

export type InscricaoSalva = { endpoint: string; p256dh: string; auth: string };

/** 404/410 do provedor = inscrição morta (desinstalou, revogou, expirou). */
export function inscricaoMorta(e: unknown): boolean {
  const status =
    e instanceof WebPushError
      ? e.statusCode
      : (e as { statusCode?: unknown } | null)?.statusCode;
  return status === 404 || status === 410;
}

// log sem endpoint (é URL de capacidade) nem dado da pessoa: só o host do
// provedor e o status
function hostDe(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "?";
  }
}

/** Manda um payload pra uma lista de inscrições e devolve os endpoints
 *  mortos. Cada envio é independente: um provedor fora do ar não segura os
 *  outros. */
export async function despachar(
  inscricoes: InscricaoSalva[],
  payload: PushPayload,
  vapid: Vapid
): Promise<string[]> {
  const corpo = JSON.stringify(payload);
  const resultados = await Promise.allSettled(
    inscricoes.map((i) =>
      sendNotification(
        { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
        corpo,
        {
          vapidDetails: vapid,
          // aviso de mentoria perde sentido depois de um dia na fila
          TTL: 60 * 60 * 24,
          urgency: "normal",
          topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
          timeout: 10_000,
        }
      )
    )
  );
  const mortos: string[] = [];
  resultados.forEach((r, i) => {
    if (r.status === "fulfilled") return;
    if (inscricaoMorta(r.reason)) {
      mortos.push(inscricoes[i].endpoint);
      return;
    }
    const status = (r.reason as { statusCode?: unknown } | null)?.statusCode ?? null;
    console.error("push: falha no envio", { provedor: hostDe(inscricoes[i].endpoint), status });
  });
  return mortos;
}

type LinhaNotificacao = {
  id?: string | null;
  profile_id: string;
  tipo: string;
  titulo: string;
  corpo?: string | null;
  href?: string | null;
};

/** Fan-out do push pras notificações in-app recém-criadas: busca as
 *  inscrições de cada destinatário, envia e poda as mortas. */
export async function enviarPushDasNotificacoes(linhas: LinhaNotificacao[]): Promise<void> {
  try {
    const vapid = vapidDoAmbiente();
    if (!vapid || !linhas.length) return;
    const destinatarios = [...new Set(linhas.map((l) => l.profile_id))];
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("user_id, endpoint, p256dh, auth")
      .in("user_id", destinatarios);
    if (error) {
      console.error("push: falha ao ler inscrições", { code: error.code ?? null });
      return;
    }
    if (!data?.length) return;
    const porPessoa = new Map<string, InscricaoSalva[]>();
    for (const s of data) {
      const lista = porPessoa.get(s.user_id) ?? [];
      lista.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth });
      porPessoa.set(s.user_id, lista);
    }
    const mortos = (
      await Promise.all(
        linhas.map((l) => {
          const inscricoes = porPessoa.get(l.profile_id);
          return inscricoes?.length
            ? despachar(inscricoes, montarPayloadPush(l), vapid)
            : Promise.resolve([]);
        })
      )
    ).flat();
    if (mortos.length) {
      const { error: errPoda } = await admin
        .from("push_subscriptions")
        .delete()
        .in("endpoint", [...new Set(mortos)]);
      if (errPoda) console.error("push: falha ao podar inscrições mortas", { code: errPoda.code ?? null });
    }
  } catch (e) {
    console.error("push: erro inesperado no envio", { nome: (e as Error)?.name ?? null });
  }
}
