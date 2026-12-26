import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { demoRole } from "./demo/mode";
import { demoChamadosFila, demoUltimasInteracoes } from "./demo/queries";

// tipos locais — interacoes ainda não entra em types.ts
// 'vinculo_resposta' (0116): reconciliação retroativa de resposta órfã —
// entra na timeline da dupla mas nunca em cap/contagem de nudge (os
// leitores filtram por tipo)
export type InteracaoTipo = "nudge" | "contato" | "apoio" | "vinculo_resposta";
// 0094 — 'in_app': o lembrete nasce na plataforma; o wa.me aberto junto é a
// entrega, não um segundo contato
export type InteracaoCanal = "whatsapp" | "email" | "outro" | "in_app";

export type Interacao = {
  dupla_id: string;
  tipo: InteracaoTipo;
  canal: InteracaoCanal;
  created_at: string;
  /** Autor do contato — vem do embed `autor:profiles!interacoes_autor_id_fkey(nome)`. */
  autor: { nome: string; nome_social?: string | null } | null;
};

/** Último contato registrado em cada dupla — Record indexado por dupla_id.
 *  O select vem ordenado desc; a primeira ocorrência de cada dupla é a mais
 *  recente. `tipo` filtra no SQL — o cap de 48h precisa do último NUDGE; um
 *  'contato' mais novo que o nudge esconderia o bloqueio da UI (o server
 *  segura, mas o botão habilitado mente). */
export const getUltimasInteracoes = cache(
  async (
    duplaIds: string[],
    tipo?: InteracaoTipo
  ): Promise<Record<string, Interacao>> => {
    if (duplaIds.length === 0) return {};
    // modo demo: últimas interações do dataset, restritas às duplas pedidas
    const demo = await demoRole();
    if (demo) return demoUltimasInteracoes(demo, duplaIds, tipo);
    const supabase = await createClient();
    let q = supabase
      .from("interacoes")
      .select(
        "dupla_id, tipo, canal, created_at, autor:profiles!interacoes_autor_id_fkey(nome)"
      )
      .in("dupla_id", duplaIds)
      .order("created_at", { ascending: false });
    if (tipo) q = q.eq("tipo", tipo);
    const { data, error } = await q;
    if (error) throw error;
    const ultimas: Record<string, Interacao> = {};
    for (const row of (data ?? []) as unknown as Interacao[]) {
      ultimas[row.dupla_id] ??= row;
    }
    return ultimas;
  }
);

/** Uma leitura só pro Início da equipe: `nudges` é a régua das 48h e
 *  `ultimas` é a memória da linha. Um contato mais novo não pode soltar o
 *  limite, e o vínculo retroativo de resposta não é ação de ninguém.
 *  `rows` vem da mais nova pra mais antiga. */
export function separaInteracoes(rows: Interacao[]) {
  const nudges: Record<string, Interacao> = {};
  const ultimas: Record<string, Interacao> = {};
  for (const row of rows) {
    if (row.tipo === "vinculo_resposta") continue;
    ultimas[row.dupla_id] ??= row;
    if (row.tipo === "nudge") nudges[row.dupla_id] ??= row;
  }
  return { nudges, ultimas };
}

export const getInteracoesDaFila = cache(async (duplaIds: string[]) => {
  if (duplaIds.length === 0) return separaInteracoes([]);
  const demo = await demoRole();
  if (demo)
    return {
      nudges: demoUltimasInteracoes(demo, duplaIds, "nudge"),
      ultimas: demoUltimasInteracoes(demo, duplaIds),
    };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interacoes")
    .select(
      "dupla_id, tipo, canal, created_at, autor:profiles!interacoes_autor_id_fkey(nome, nome_social)"
    )
    .in("dupla_id", duplaIds)
    .in("tipo", ["nudge", "contato", "apoio"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return separaInteracoes((data ?? []) as unknown as Interacao[]);
});

export type ChamadoDeApoio = {
  id: string;
  dupla_id: string | null;
  atribuido_a: string | null;
  atribuido_nome: string | null;
};

/** Origens de um pedido de apoio: o registro do mentor e a avaliação do jovem. */
const ORIGENS_APOIO = ["registro", "avaliacao_jovem"] as const;

/** Chamados de apoio ainda abertos das duplas da lista, do mais novo pro mais
 *  antigo. Falha vira lista vazia: o Início não cai por causa disso. */
export const getChamadosDeApoio = cache(
  async (duplaIds: string[]): Promise<ChamadoDeApoio[]> => {
    if (duplaIds.length === 0) return [];
    const demo = await demoRole();
    if (demo) {
      const ids = new Set(duplaIds);
      return demoChamadosFila(demo).filter(
        (c) =>
          c.dupla_id != null &&
          ids.has(c.dupla_id) &&
          c.status !== "resolvido" &&
          (ORIGENS_APOIO as readonly string[]).includes(c.origem)
      );
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("chamados")
      .select(
        "id, dupla_id, atribuido_a, atribuido:profiles!chamados_atribuido_a_fkey(nome, nome_social)"
      )
      .in("dupla_id", duplaIds)
      .in("origem", [...ORIGENS_APOIO])
      .neq("status", "resolvido")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("getChamadosDeApoio:", error);
      return [];
    }
    type Linha = Omit<ChamadoDeApoio, "atribuido_nome"> & {
      atribuido: { nome: string; nome_social: string | null } | null;
    };
    return ((data ?? []) as unknown as Linha[]).map(({ atribuido, ...c }) => ({
      ...c,
      atribuido_nome: atribuido?.nome_social || atribuido?.nome || null,
    }));
  }
);
