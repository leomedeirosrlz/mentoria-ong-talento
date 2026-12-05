"use server";

import { revalidatePath } from "next/cache";
import { demoAtivo } from "./demo/mode";
import { DEMO_MSG } from "./demo/shared";
import { me } from "./sessao-action";
import { erroAmigavel as erroAmigavelBase } from "./utils";
import type { PayloadRegularizacao } from "@/components/campanha/shared/tipos";

/** Actions da 031. Toda decisão de permissão, janela, estoque e números
 *  cobertos fica nas RPCs definer; a action só valida formato, converte erro
 *  e revalida as superfícies. Não existe caminho de UI para inclusão
 *  retroativa de participante nem escrita direta nas tabelas da campanha. */

function erroCampanha(error: { message: string; code?: string }): string {
  if (error.code === "P0001" && error.message) return error.message;
  return erroAmigavelBase(error);
}

function motivoValido(motivo: string): string | null {
  const limpo = motivo.trim();
  if (limpo.length < 3 || limpo.length > 200) {
    return "Informe um motivo entre 3 e 200 caracteres.";
  }
  return null;
}

function revalidarCampanha(duplaId?: string) {
  revalidatePath("/");
  revalidatePath("/campanha");
  revalidatePath("/campanha/coordenacao");
  revalidatePath("/jovem");
  revalidatePath("/jovem/campanha");
  revalidatePath("/jovem/agenda");
  revalidatePath("/agenda");
  if (duplaId) revalidatePath(`/campanha/anistia/${duplaId}`);
}

async function contexto() {
  if (await demoAtivo()) return { error: DEMO_MSG } as const;
  const { supabase, me: eu } = await me();
  if (!eu) return { error: "Sessão expirada. Entre de novo." } as const;
  return { supabase, eu } as const;
}

/** Envio do wizard de regularização. Os números efetivamente cobertos são
 *  recalculados no servidor do snapshot D0; a seleção do cliente é só intenção
 *  de UX e nunca é enviada como verdade. Quantidade em branco significa
 *  estimativa e usa a contagem dos passos escolhidos na tela. */
export async function registrarRegularizacaoCampanha(input: PayloadRegularizacao) {
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  const declarados = input.quantidadeDeclarada ?? input.numerosSelecionados.length;
  if (!Number.isInteger(declarados) || declarados < 0) {
    return { error: "Informe uma quantidade declarada válida." };
  }
  if (input.resumo.trim().length === 0 || input.combinadoRetomada.trim().length === 0) {
    return { error: "Preencha o resumo e o combinado de retomada." };
  }
  const { data, error } = await ctx.supabase.rpc("campanha_anistia_registrar", {
    p_dupla: input.duplaId,
    p_declarados: declarados,
    p_declarados_estimativa: input.quantidadeDeclarada == null,
    p_resumo: input.resumo.trim(),
    p_combinado: input.combinadoRetomada.trim(),
  });
  if (error) return { error: erroCampanha(error) };
  revalidarCampanha(input.duplaId);
  return { ok: true, id: data };
}

type OperacaoParticipante =
  | "campanha_kit_contestar"
  | "campanha_kit_contestacao_rejeitar"
  | "campanha_excecao_conceder"
  | "campanha_entrega_registrar"
  | "campanha_entrega_desbloquear"
  | "campanha_entrega_ajuste_registrar"
  | "campanha_entrega_ajuste_encerrar"
  | "campanha_entrega_rebaixar"
  | "campanha_entrega_rebaixamento_reverter";

async function operacaoParticipante(
  rpc: OperacaoParticipante,
  input: { campanhaId: string; profileId: string; motivo?: string; obs?: string }
) {
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  if (rpc !== "campanha_entrega_registrar") {
    const invalido = motivoValido(input.motivo ?? "");
    if (invalido) return { error: invalido };
  }
  const args = {
    p_campanha: input.campanhaId,
    p_profile: input.profileId,
    ...(rpc === "campanha_entrega_registrar"
      ? { p_obs: input.obs?.trim() || null }
      : { p_motivo: input.motivo!.trim() }),
  };
  const { error } = await ctx.supabase.rpc(rpc, args as never);
  if (error) return { error: erroCampanha(error) };
  revalidarCampanha();
  return { ok: true };
}

export async function contestarRegularizacaoKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_kit_contestar", input);
}

export async function rejeitarContestacaoKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_kit_contestacao_rejeitar", input);
}

export async function concederExcecaoKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_excecao_conceder", input);
}

export async function registrarEntregaKit(input: { campanhaId: string; profileId: string; obs?: string }) {
  return operacaoParticipante("campanha_entrega_registrar", input);
}

export async function desbloquearEntregaKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_entrega_desbloquear", input);
}

export async function registrarAjusteEntregaKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_entrega_ajuste_registrar", input);
}

export async function encerrarAjusteEntregaKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_entrega_ajuste_encerrar", input);
}

export async function rebaixarKitParaPadrao(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_entrega_rebaixar", input);
}

export async function reverterRebaixamentoKit(input: { campanhaId: string; profileId: string; motivo: string }) {
  return operacaoParticipante("campanha_entrega_rebaixamento_reverter", input);
}

export async function anularRegularizacaoCampanha(input: {
  campanhaId: string;
  regularizacaoId: string;
  motivo: string;
}) {
  const invalido = motivoValido(input.motivo);
  if (invalido) return { error: invalido };
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  const { error } = await ctx.supabase.rpc("campanha_anistia_anular", {
    p_campanha: input.campanhaId,
    p_id: input.regularizacaoId,
    p_motivo: input.motivo.trim(),
  });
  if (error) return { error: erroCampanha(error) };
  revalidarCampanha();
  return { ok: true };
}

export async function liberarEntregasCampanha(campanhaId: string) {
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  const { error } = await ctx.supabase.rpc("campanha_entrega_liberar", {
    p_campanha: campanhaId,
  });
  if (error) return { error: erroCampanha(error) };
  revalidarCampanha();
  return { ok: true };
}

export async function aprovarCoberturaRematchCampanha(input: {
  duplaId: string;
  origemAnistiaId: string;
  numeros: number[];
  motivo: string;
}) {
  const invalido = motivoValido(input.motivo);
  if (invalido) return { error: invalido };
  if (input.numeros.length === 0) return { error: "Selecione ao menos um passo da cobertura." };
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  const { error } = await ctx.supabase.rpc("campanha_rematch_cobertura_aprovar", {
    p_dupla: input.duplaId,
    p_origem_anistia: input.origemAnistiaId,
    p_numeros: input.numeros,
    p_motivo: input.motivo.trim(),
  });
  if (error) return { error: erroCampanha(error) };
  revalidarCampanha(input.duplaId);
  return { ok: true };
}

/** A aprovação grava uma linha por número e a RPC revoga por linha. O painel
 *  opera o lote visual: cada id segue em sequência e a primeira falha
 *  interrompe, com o aviso de quantas linhas já foram revogadas (não há
 *  transação única entre RPCs). */
export async function revogarCoberturaRematchCampanha(input: {
  coberturaIds: string[];
  motivo: string;
}) {
  const invalido = motivoValido(input.motivo);
  if (invalido) return { error: invalido };
  if (!Array.isArray(input.coberturaIds) || input.coberturaIds.length === 0) {
    return { error: "Selecione ao menos uma cobertura para revogar." };
  }
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error };
  let feitas = 0;
  for (const coberturaId of input.coberturaIds) {
    const { error } = await ctx.supabase.rpc("campanha_rematch_cobertura_revogar", {
      p_cobertura: coberturaId,
      p_motivo: input.motivo.trim(),
    });
    if (error) {
      const base = erroCampanha(error);
      return {
        error: feitas > 0
          ? `Revogação interrompida após ${feitas} de ${input.coberturaIds.length} passos. ${base}`
          : base,
      };
    }
    feitas += 1;
  }
  revalidarCampanha();
  return { ok: true };
}
