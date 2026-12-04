import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { demoRole } from "./demo/mode";
import { demoMeuEnderecoCivil } from "./demo/queries";
import type { Endereco } from "./types";

// Leituras self-service do cadastro dinâmico. As RPCs devolvem jsonb porque o
// shape de endereço já é o contrato canônico compartilhado com a assinatura.

export const getMeuEnderecoCivil = cache(async (): Promise<Endereco | null> => {
  const demo = await demoRole();
  if (demo) return demoMeuEnderecoCivil(demo);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("meu_endereco_civil");
  if (error) throw error;
  return (data as Endereco | null) ?? null;
});

export const getJovemMeuEnderecoCivil = cache(async (): Promise<Endereco | null> => {
  const demo = await demoRole();
  if (demo) return demoMeuEnderecoCivil("mentorado");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("jovem_meu_endereco_civil");
  if (error) throw error;
  return (data as Endereco | null) ?? null;
});
