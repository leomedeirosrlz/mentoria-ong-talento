import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { demoRole } from "./demo/mode";

export type DuplaEventoStatusRow = {
  dupla_id: string;
  tipo: string;
  de: string | null;
  para: string | null;
  em: string;
};

/** Histórico append-only de transições de status/desfecho das duplas
 *  (migration 0140). Hoje só a retrospectiva agregada lê: a sequência
 *  pausada→ativa vira o fato de retorno do capítulo. Leitura em lote por
 *  carga, nunca por dupla solta em loop. Falha degrada pra [] — a edição
 *  sai sem o fato de retorno, como as demais leituras complementares.
 *  RLS (0140): coordenação lê tudo; mentor/supervisor só as próprias
 *  duplas; a JOVEM não está na policy — na carga dela a lista vem vazia e
 *  nenhum fato de retorno é emitido até a policy ser revista (alçada do
 *  lead, não desta fatia). */
export async function getDuplaEventosStatus(
  duplaIds: readonly string[],
  cliente?: SupabaseClient,
): Promise<DuplaEventoStatusRow[]> {
  if (!duplaIds.length) return [];
  if (!cliente) {
    const demo = await demoRole();
    if (demo) return [];
  }
  const supabase = cliente ?? (await createClient());
  const { data, error } = await supabase
    .from("dupla_eventos")
    .select("dupla_id, tipo, de, para, em")
    .in("dupla_id", [...duplaIds])
    .order("em", { ascending: true });
  if (error) {
    console.error("getDuplaEventosStatus:", error);
    return [];
  }
  return (data ?? []) as DuplaEventoStatusRow[];
}
