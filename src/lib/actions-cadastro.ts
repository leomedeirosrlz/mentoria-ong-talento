"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { demoAtivo } from "./demo/mode";
import { DEMO_MSG } from "./demo/shared";
import { parseEnderecoCivilForm } from "./endereco-civil";
import { erroAmigavel } from "./utils";
import type { Endereco } from "./types";

type ResultadoEndereco = { ok: true; endereco: Endereco } | { error: string };
type ResultadoConfirmacao = { ok: true; confirmadoEm: string } | { error: string };

async function sessaoCadastro() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const sub = claimsData?.claims?.sub;
  if (!sub) return { supabase, eu: null };
  const { data: eu } = await supabase
    .from("profiles")
    .select("id, role, ativo")
    .eq("user_id", sub)
    .maybeSingle();
  return { supabase, eu };
}

function revalidarCadastro(role: string | null | undefined) {
  if (role === "mentorado") {
    revalidatePath("/jovem");
    revalidatePath("/jovem/perfil");
    return;
  }
  revalidatePath("/", "layout");
}

export async function salvarMeuEnderecoCivil(formData: FormData): Promise<ResultadoEndereco> {
  if (await demoAtivo()) return { error: DEMO_MSG };
  const endereco = parseEnderecoCivilForm(formData);
  if ("error" in endereco) return endereco;
  const { supabase, eu } = await sessaoCadastro();
  if (!eu?.ativo) return { error: "Sessão expirada. Entre de novo." };
  const rpc = eu.role === "mentorado" ? "jovem_set_endereco_civil" : "profile_set_endereco_civil";
  const { data, error } = await supabase.rpc(rpc, { p_endereco: endereco });
  if (error) return { error: erroAmigavel(error) };
  revalidarCadastro(eu.role);
  return { ok: true, endereco: data as Endereco };
}

export async function confirmarMeuCadastro(): Promise<ResultadoConfirmacao> {
  if (await demoAtivo()) return { error: DEMO_MSG };
  const { supabase, eu } = await sessaoCadastro();
  if (!eu?.ativo) return { error: "Sessão expirada. Entre de novo." };
  const { data, error } = await supabase.rpc("confirmar_meu_cadastro");
  if (error) return { error: erroAmigavel(error) };
  revalidarCadastro(eu.role);
  return { ok: true, confirmadoEm: String(data) };
}
