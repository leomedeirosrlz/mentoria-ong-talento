import { createHash, timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPushDasNotificacoes } from "@/lib/push/enviar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/push/disparo — chamado SÓ pelo gatilho central da 0263
// (trigger AFTER INSERT em notificacoes → pg_net) com {ids: uuid[]}. Toda
// notificação criada, venha de notificar() ou de RPC/trigger SQL, passa por
// aqui. O corpo traz só ids: as rows são relidas com service role, então
// uma chamada forjada não injeta texto — no máximo reenviaria aviso que já
// existe, e ainda precisa do bearer.
//
// Auth: `Authorization: Bearer $PUSH_DISPARO_SEGREDO` (o mesmo valor guardado
// no Vault como push_disparo_segredo). Sem env → 503; bearer errado → 401.
// Pública no middleware (o pg_net não tem sessão); nunca redirect.

const IDS_MAX = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// compara digests de tamanho fixo: timingSafeEqual exige o mesmo tamanho e
// não vaza o comprimento do segredo
function bearerConfere(recebido: string | null, segredo: string): boolean {
  if (!recebido) return false;
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(`Bearer ${segredo}`).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const segredo = process.env.PUSH_DISPARO_SEGREDO;
  if (!segredo) {
    return NextResponse.json(
      { error: "PUSH_DISPARO_SEGREDO não configurado: push desligado." },
      { status: 503 }
    );
  }
  if (!bearerConfere(request.headers.get("authorization"), segredo)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }
  const ids = (corpo as { ids?: unknown } | null)?.ids;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > IDS_MAX ||
    !ids.every((id) => typeof id === "string" && UUID.test(id))
  ) {
    return NextResponse.json({ error: "ids inválidos." }, { status: 400 });
  }
  const unicos = [...new Set(ids as string[])];

  // responde já e envia depois: o pg_net não precisa esperar os provedores
  // de push (cada envio tem timeout próprio de 10s)
  after(async () => {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("notificacoes")
        .select("id, profile_id, tipo, titulo, corpo, href")
        .in("id", unicos);
      if (error) {
        console.error("push: falha ao reler notificações", { code: error.code ?? null });
        return;
      }
      await enviarPushDasNotificacoes(data ?? []);
    } catch (e) {
      console.error("push: erro inesperado no disparo", { nome: (e as Error)?.name ?? null });
    }
  });

  return NextResponse.json({ ok: true, recebidos: unicos.length }, { status: 202 });
}
