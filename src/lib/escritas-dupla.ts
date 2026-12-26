// Gestos do dia a dia da dupla (encontro e combinado) num lugar só: a tela
// (actions.ts) e a Liza (ia/tools.ts, chat e MCP) chamam as MESMAS funções.
// A RLS deixa a coordenação escrever em encontros e combinados pra corrigir
// dado; quem limita o gesto ao papel certo é este código — por isso ele não
// pode existir em duas cópias.
//
// Contrato igual ao de lib/escritas: recebe o client da pessoa (sessão, PAT
// ou OAuth), devolve {error} | {ok}, nunca lança e não toca em cache nem
// revalidação — isso fica com quem chama.

import type { SupabaseClient } from "@supabase/supabase-js";
import { maxEncontros } from "@/lib/ciclo";
import { urlOk, type AtorEscrita } from "@/lib/escritas";
import { temPapel } from "@/lib/types";
import { erroAmigavel } from "@/lib/utils";

export type ResultadoGesto = { error: string } | { ok: true; duplaId: string };

type DuplaEmbutida = { status: string } | { status: string }[] | null | undefined;
const statusDaDupla = (d: DuplaEmbutida) =>
  (Array.isArray(d) ? d[0] : d)?.status ?? null;

const DUPLA_INATIVA = "Essa dupla não está ativa.";

// ---------- agenda ----------

/** Encontro agendado do mesmo mentorado em OUTRA dupla a menos de 1h. */
export type ConflitoNaAgenda = {
  numero: number;
  data_hora: string;
  trilha: "dpp" | "especialista";
};

/** A RPC é definer porque o mentor não lê a outra trilha do jovem. Aviso de
 *  apoio: a falha volta marcada, nunca como erro. */
export async function lerConflitos(
  supabase: SupabaseClient,
  duplaId: string,
  quando: Date
): Promise<{ conflitos: ConflitoNaAgenda[]; falhou: boolean }> {
  const { data, error } = await supabase.rpc("conflito_encontro", {
    p_dupla: duplaId,
    p_data_hora: quando.toISOString(),
  });
  if (error) {
    console.error("conflito_encontro:", error);
    return { conflitos: [], falhou: true };
  }
  return {
    conflitos: (Array.isArray(data) ? data : []) as ConflitoNaAgenda[],
    falhou: false,
  };
}

// ---------- encontro ----------

/** Encontro que passou e não rolou. Só data vencida de dupla ativa. */
export async function marcarNaoAconteceuCore(
  supabase: SupabaseClient,
  encontroId: string
): Promise<ResultadoGesto> {
  const { data: enc } = await supabase
    .from("encontros")
    .select("data_hora, dupla_id, duplas(status)")
    .eq("id", encontroId)
    .single();
  if (enc && new Date(enc.data_hora).getTime() > Date.now()) {
    return { error: "Esse encontro ainda não aconteceu." };
  }
  const status = statusDaDupla(enc?.duplas);
  if (status && status !== "ativa") return { error: DUPLA_INATIVA };
  const { data, error } = await supabase
    .from("encontros")
    .update({ status: "nao_aconteceu" })
    .eq("id", encontroId)
    // "remarcado" é status legado (a RPC de remarcação grava "agendado" de
    // novo) — uma row vencida nele tem a mesma ambiguidade e precisa poder
    // ser encerrada como não-aconteceu, senão fica presa pra sempre
    .in("status", ["agendado", "remarcado"])
    .select("id");
  if (error) return { error: erroAmigavel(error) };
  if (!data?.length) return { error: "Esse encontro não está mais agendado." };
  return { ok: true, duplaId: String(enc?.dupla_id ?? "") };
}

export async function desfazerNaoAconteceuCore(
  supabase: SupabaseClient,
  encontroId: string
): Promise<ResultadoGesto> {
  // dupla fechada é histórico congelado: a tela esconde o Desfazer e aqui
  // vale a mesma guarda do marcar
  const { data: enc } = await supabase
    .from("encontros")
    .select("dupla_id, duplas(status)")
    .eq("id", encontroId)
    .single();
  const status = statusDaDupla(enc?.duplas);
  if (status && status !== "ativa") return { error: DUPLA_INATIVA };
  const { data, error } = await supabase
    .from("encontros")
    .update({ status: "agendado" })
    .eq("id", encontroId)
    .eq("status", "nao_aconteceu")
    .select("id");
  if (error) return { error: erroAmigavel(error) };
  if (!data?.length) {
    return { error: 'Esse encontro não está marcado como "não aconteceu".' };
  }
  return { ok: true, duplaId: String(enc?.dupla_id ?? "") };
}

/** Troca SÓ o link da chamada de um encontro agendado. O mentor da dupla
 *  escreve direto (a RLS escopa à dupla dele); o jovem passa pela RPC
 *  definer da 0256, que valida vínculo, status e futuro no banco. Link
 *  vazio remove (gesto legítimo: a chamada saiu da plataforma). */
export async function salvarLinkEncontroCore(
  supabase: SupabaseClient,
  eu: AtorEscrita,
  params: { encontroId: string; link: string | null }
): Promise<ResultadoGesto> {
  // quem combina a chamada é a dupla — coordenação e auxiliar acompanham e
  // copiam o link, nunca editam
  if (
    !temPapel(eu, "mentor_dpp") &&
    !temPapel(eu, "mentor_especialista") &&
    eu.role !== "mentorado"
  ) {
    return {
      error: "O link da chamada é combinado pela dupla. A coordenação acompanha.",
    };
  }
  const { encontroId, link } = params;
  const { data: encontro } = await supabase
    .from("encontros")
    .select("id, numero, status, data_hora, dupla_id, duplas(status, trilha)")
    .eq("id", encontroId)
    .maybeSingle();
  if (!encontro) return { error: "Encontro não encontrado." };
  // remarcado é legado mantido: a row ainda é agendável, só o status ficou
  // velho — bloquear impedia trocar o link
  if (encontro.status !== "agendado" && encontro.status !== "remarcado") {
    return { error: "Só dá pra mexer no link de um encontro agendado." };
  }
  const status = statusDaDupla(encontro.duplas);
  if (status && status !== "ativa") return { error: DUPLA_INATIVA };
  const linkLimpo = link?.trim() || null;
  if (linkLimpo && !urlOk(linkLimpo)) {
    return {
      error: "Confira o link: precisa ser um endereço completo (https://…).",
    };
  }

  if (eu.role === "mentorado") {
    const { data, error } = await supabase.rpc("salvar_link_encontro_mentorado", {
      p_encontro: encontroId,
      p_link: linkLimpo,
    });
    if (error) return { error: erroAmigavel(error) };
    const recusa = (data as { error?: unknown } | null)?.error;
    if (typeof recusa === "string" && recusa) return { error: recusa };
  } else {
    // o filtro de status + select: se a row mudou entre a leitura e o update
    // (ou a RLS escondeu), nada é escrito e o vazio vira erro, não sucesso mudo
    const { data, error } = await supabase
      .from("encontros")
      .update({ link: linkLimpo })
      .eq("id", encontroId)
      .in("status", ["agendado", "remarcado"])
      .select("id");
    if (error) return { error: erroAmigavel(error) };
    if (!data?.length) return { error: "Esse encontro não está mais agendado." };
  }
  return { ok: true, duplaId: String(encontro.dupla_id) };
}

// ---------- combinado ----------

/** Combinado no nº do guia. A chave é (dupla_id, numero): existe antes do
 *  encontro agendado e não se move com remarcação. Responsável "mentor" é o
 *  antigo afazer — o jovem não vê (0070 filtra responsavel = 'mentorado'). */
export async function criarCombinadoCore(
  supabase: SupabaseClient,
  eu: AtorEscrita,
  params: {
    duplaId: string;
    numero: number;
    descricao: string;
    responsavel: "mentor" | "mentorado";
    prazo?: string | null;
  }
): Promise<ResultadoGesto> {
  const { duplaId, numero, descricao, responsavel, prazo } = params;
  // o combinado é da dupla — a coordenação só marca feito
  if (!temPapel(eu, "mentor_dpp") && !temPapel(eu, "mentor_especialista")) {
    return {
      error: "O combinado é da dupla. A coordenação só pode marcar como feito.",
    };
  }
  if (responsavel !== "mentor" && responsavel !== "mentorado") {
    return { error: "Escolha quem fica responsável pelo combinado." };
  }

  const { data: d } = await supabase
    .from("duplas")
    .select("status, trilha, cronograma_id")
    .eq("id", duplaId)
    .single();
  if (!d) return { error: "Dupla não encontrada." };
  if (d.status !== "ativa") return { error: DUPLA_INATIVA };
  if (d.trilha !== "especialista" && !d.cronograma_id) {
    return {
      error:
        "Essa dupla está sem cronograma. A coordenação vincula um na edição da dupla.",
    };
  }

  // teto de nº por trilha; no DPP é o do cronograma DELA, não do calendário
  // global
  const maxNum =
    d.trilha === "especialista"
      ? maxEncontros("especialista")
      : ((
          await supabase
            .from("ciclo_eventos")
            .select("numero")
            .eq("tipo", "encontro")
            .eq("cronograma_id", d.cronograma_id!)
            .order("numero", { ascending: false })
            .limit(1)
            .maybeSingle()
        ).data?.numero ?? 16);
  if (!Number.isInteger(numero) || numero < 1 || numero > maxNum) {
    return { error: "Escolha um encontro da lista." };
  }

  const limpo = descricao.trim();
  if (limpo.length < 2) {
    return { error: "Escreva o combinado antes de adicionar." };
  }
  if (limpo.length > 500) {
    return { error: "Combinado muito longo (máx. 500 caracteres)." };
  }
  const prazoLimpo = prazo?.trim() ?? "";
  if (prazoLimpo && !/^\d{4}-\d{2}-\d{2}$/.test(prazoLimpo)) {
    return { error: "Confira a data do prazo." };
  }

  const { error } = await supabase.from("encaminhamentos").insert({
    dupla_id: duplaId,
    numero,
    descricao: limpo,
    responsavel,
    prazo: prazoLimpo || null,
    created_by: eu.id,
  });
  if (error) return { error: erroAmigavel(error) };
  return { ok: true, duplaId };
}

/** Marca ou desmarca um combinado. A dupla sai da PRÓPRIA linha: quem chama
 *  não informa de qual dupla é, então a guarda de dupla encerrada não
 *  depende de um id que o modelo preencheu. */
export async function marcarCombinadoCore(
  supabase: SupabaseClient,
  params: { id: string; feito: boolean }
): Promise<ResultadoGesto> {
  const SEM_LINHA =
    "Não foi possível concluir. Recarregue a página e tente de novo.";
  const { data: linha } = await supabase
    .from("encaminhamentos")
    .select("dupla_id, duplas(status)")
    .eq("id", params.id)
    .maybeSingle();
  if (!linha) return { error: SEM_LINHA };
  const status = statusDaDupla(linha.duplas);
  if (status && status !== "ativa" && status !== "pausada") {
    return { error: "Essa dupla não está mais ativa." };
  }
  const { data, error } = await supabase
    .from("encaminhamentos")
    .update({ status: params.feito ? "feito" : "pendente" })
    .eq("id", params.id)
    .select("id");
  if (error) return { error: erroAmigavel(error) };
  if (!data?.length) return { error: SEM_LINHA };
  return { ok: true, duplaId: String(linha.dupla_id) };
}
