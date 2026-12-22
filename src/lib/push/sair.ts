import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";
import { COOKIE_PUSH } from "./payload";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Chamado pelo signOut ANTES de encerrar a sessão (a RLS precisa do dono):
 *  apaga a inscrição de push deste navegador, pra que avisos da conta não
 *  sigam chegando num aparelho compartilhado. Nunca impede o logout. */
export async function apagarInscricaoPushDoNavegador(supabase: Supa): Promise<void> {
  try {
    const jar = await cookies();
    const id = jar.get(COOKIE_PUSH)?.value;
    if (!id) return;
    jar.delete(COOKIE_PUSH);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    const { error } = await supabase.from("push_subscriptions").delete().eq("id", id);
    if (error) console.error("push: falha ao apagar inscrição no logout", { code: error.code ?? null });
  } catch (e) {
    console.error("push: erro no logout", { nome: (e as Error)?.name ?? null });
  }
}
