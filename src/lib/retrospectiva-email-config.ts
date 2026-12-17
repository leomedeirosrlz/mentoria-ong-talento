// Configuração do e-mail "Sua retrospectiva está pronta" (migration 0259).
// A tabela é singleton (id=true) e a ausência da row significa ligado, o
// padrão anterior à chave. Leitura sempre fail-safe: erro vira ok:false e
// quem envia escolhe não mandar em vez de arriscar.

import type { createClient } from "./supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type LeituraConfigEmailRetrospectiva =
  | { ok: true; enviarEmails: boolean }
  | { ok: false };

export async function lerConfigEmailRetrospectiva(
  supabase: Supabase,
): Promise<LeituraConfigEmailRetrospectiva> {
  try {
    const { data, error } = await supabase
      .from("retrospectiva_email_config")
      .select("enviar_emails")
      .eq("id", true)
      .maybeSingle();
    if (error) return { ok: false };
    if (!data) return { ok: true, enviarEmails: true };
    return { ok: true, enviarEmails: data.enviar_emails !== false };
  } catch {
    return { ok: false };
  }
}
