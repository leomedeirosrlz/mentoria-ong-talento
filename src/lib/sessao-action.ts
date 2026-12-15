import { createClient } from "./supabase/server";
import type { AppRole } from "./types";

/** Normaliza o embed `profile_papeis` pro `papeis` efetivo — união do role
 *  primário com as linhas do embed (o primário também vive lá; o dedupe
 *  cobre linha órfã ou embed escondido pela RLS). Mesmo padrão do
 *  comPapeis de queries.ts, mas aqui o primário entra na união porque os
 *  callers decidem por temPapel, não por role. */
const comPapeis = <T extends { role: AppRole | null }>(
  p: T & { profile_papeis?: { papel: AppRole }[] | null }
): Omit<T, "profile_papeis"> & { papeis: AppRole[] } => {
  const { profile_papeis, ...rest } = p;
  return {
    ...rest,
    papeis: [
      ...new Set<AppRole>([
        ...(p.role ? [p.role] : []),
        ...(profile_papeis ?? []).map((r) => r.papel),
      ]),
    ],
  };
};

export async function me(cliente = createClient) {
  const supabase = await cliente();
  const { data: claimsData } = await supabase.auth.getClaims();
  const { data } = await supabase
    .from("profiles")
    .select("id, role, nome, ativo, consent_lgpd_em, profile_papeis(papel)")
    .eq("user_id", (claimsData?.claims?.sub as string) ?? "")
    .single();
  return { supabase, me: data ? comPapeis(data) : data };
}
