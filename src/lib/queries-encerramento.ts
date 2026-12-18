import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { demoRole } from "./demo/mode";
import {
  demoEncerramentoDaDupla,
  demoEncerramentos,
  demoEncerramentosPendentes,
} from "./demo/encerramento-data";
import { demoAvaliacao360DaDupla } from "./demo/forms-data";
import type { Encerramento } from "./types";

/** O encerramento da dupla (0 ou 1 — unique(dupla_id)). Legível por
 *  coordenação + mentor/supervisor da dupla (policy encerramentos_select);
 *  a row pode existir antes da decisão (0102 cria no último encontro).
 *  Falha degrada pra null (a seção some da ficha) — com log, como as demais
 *  leituras complementares. */
export const getEncerramentoDaDupla = cache(
  async (
    duplaId: string,
    cliente?: SupabaseClient
  ): Promise<Encerramento | null> => {
    if (!cliente) {
      // modo demo: encerramento fake só no escopo do papel
      const demo = await demoRole();
      if (demo) return demoEncerramentoDaDupla(demo, duplaId);
    }
    const supabase = cliente ?? (await createClient());
    const { data, error } = await supabase
      .from("encerramentos")
      .select(
        `id, dupla_id, tipo, checklist, resumo_jornada, decidido_por,
         created_at, decidido:profiles!encerramentos_decidido_por_fkey(nome, nome_social)`
      )
      .eq("dupla_id", duplaId)
      .maybeSingle();
    if (error) {
      console.error("getEncerramentoDaDupla:", error);
      return null;
    }
    if (!data) return null;
    const row = data as Record<string, unknown>;
    // embed to-one pode voltar como array no tipo do supabase-js
    const emb = Array.isArray(row.decidido) ? row.decidido[0] : row.decidido;
    return {
      ...(row as unknown as Encerramento),
      decidido:
        (emb as { nome: string; nome_social?: string | null } | null) ?? null,
    };
  }
);

/** ids das duplas com o rito de encerramento em aberto: rows de
 *  `encerramentos` sem decisão (tipo/decidido_por null). Alimenta a agenda
 *  da coordenação (o motivo "encerramento" do paraAcompanhar) e o espelho do
 *  mentor (o card do mentorado cobra o fechamento na ficha). O filtro por
 *  status da dupla NÃO vai na query: quem consome já tem a lista de duplas e
 *  decide o recorte (só 'concluida' cobra o rito; a row pendente de dupla
 *  ativa é peça chegando cedo, não pendência). RLS (encerramentos_select) faz
 *  o escopo: coord todas, mentor/supervisor só os da própria dupla. Falha
 *  degrada pra [] com log — mesma disciplina das leituras complementares. */
export const getEncerramentosPendentes = cache(
  async (): Promise<string[]> => {
    const demo = await demoRole();
    if (demo) return demoEncerramentosPendentes(demo);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("encerramentos")
      .select("dupla_id")
      .eq("tipo", "pendente");
    if (error) {
      console.error("getEncerramentosPendentes:", error);
      return [];
    }
    return (data ?? []).map((r) => r.dupla_id);
  }
);

/** Data da resposta da avaliação final mais recente da dupla — derivação
 *  por join (resposta ← link ← form oficial), sem coluna nova em
 *  encerramentos: o checklist é vocabulário fechado e a resposta já sabe a
 *  que dupla/link pertence. Depois da REALIZA-230 são dois instrumentos
 *  (um por lado), então vale a resposta mais recente de qualquer um: o
 *  item do checklist é "enviada ao mentor e ao mentorado". null = nenhuma
 *  resposta oficial (marcação manual antiga) ou papel sem acesso aos
 *  forms — a UI só omite o "via formulário em dd/mm". */
export const getAvaliacao360DaDupla = cache(
  async (duplaId: string): Promise<string | null> => {
    const demo = await demoRole();
    // demo: a resposta da avaliação final da dupla d-fim — o "via
    // formulário em dd/mm" do checklist aparece na ficha como na real
    if (demo) return demoAvaliacao360DaDupla(demo, duplaId);
    const supabase = await createClient();
    const { data: forms, error } = await supabase
      .from("formularios")
      .select("id")
      .in("sistema", ["avaliacao_final_mentorado", "avaliacao_final_mentor"]);
    if (error) {
      console.error("getAvaliacao360DaDupla (forms):", error);
      return null;
    }
    if (!forms?.length) return null;
    const { data, error: e2 } = await supabase
      .from("formulario_respostas")
      .select("respondido_em, link:formulario_links!inner(id)")
      .eq("link.dupla_id", duplaId)
      .in(
        "link.formulario_id",
        forms.map((f) => f.id)
      )
      .order("respondido_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (e2) {
      console.error("getAvaliacao360DaDupla:", e2);
      return null;
    }
    return (data?.respondido_em as string | undefined) ?? null;
  }
);

/** Todas as rows de `encerramentos` no escopo do papel (RLS) com o decisor
 *  embedado — a seção acionável de encerramento do relatório operacional
 *  (REALIZA-389) precisa de pendentes E decididos de uma vez; a ficha segue
 *  lendo só a sua row por getEncerramentoDaDupla. Falha degrada pra [] com
 *  log — a seção cai vazia em vez de quebrar o hub. */
export const getEncerramentos = cache(
  async (): Promise<Encerramento[]> => {
    const demo = await demoRole();
    if (demo) return demoEncerramentos(demo);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("encerramentos")
      .select(
        `id, dupla_id, tipo, checklist, resumo_jornada, decidido_por,
         created_at, decidido:profiles!encerramentos_decidido_por_fkey(nome, nome_social)`
      )
      .order("created_at");
    if (error) {
      console.error("getEncerramentos:", error);
      return [];
    }
    return (data ?? []).map((r) => {
      const row = r as Record<string, unknown>;
      const emb = Array.isArray(row.decidido) ? row.decidido[0] : row.decidido;
      return {
        ...(row as unknown as Encerramento),
        decidido:
          (emb as { nome: string; nome_social?: string | null } | null) ?? null,
      };
    });
  }
);
