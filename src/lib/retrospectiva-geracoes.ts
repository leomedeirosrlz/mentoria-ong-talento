// Wiring de SERVIDOR da persistência versionada das edições agregadas
// (Fatia E3 / F14-F16 / C2-C3). O núcleo puro — tipos, montagem, omissão,
// diff, o persistir com registrar injetado — mora em
// ./retrospectiva-geracoes-core porque a fila de revisão (client) importa
// dele; este módulo aqui nunca pode parar num bundle de browser: ele puxa
// supabase/server e o admin service_role. SERVER ONLY.
//
// Invariantes que o banco garante e este módulo respeita:
//   · leitor NUNCA vê rascunho/revisada — retrospectiva_publicada_leitor
//     só expõe estado 'publicada' do próprio my_profile_id();
//   · publicada é imutável: correção é versão nova, nunca emenda;
//   · mesma fontes_hash na versão viva = no-op (a fila não enche de
//     fadiga de re-revisão idêntica).

import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import {
  persistirRascunhosComRegistrar,
  type FilaRetrospectivaItem,
  type RegistrarGeracao,
  type ResultadoPersistencia,
} from "./retrospectiva-geracoes-core";
import type { RetroDryRunPar } from "./retrospectiva-dry-run";
import type { Json } from "./database.types";

// re-exporta o núcleo para os consumidores server-side existentes (actions,
// página da fila, testes) sem que cada um precise conhecer o split
export {
  diffMontagens,
  fatosSnapshotDaCarga,
  montagemDoRascunho,
  omitirConectorNaMontagem,
  persistirRascunhosComRegistrar,
} from "./retrospectiva-geracoes-core";
export type {
  FilaRetrospectivaItem,
  MontagemPersistida,
  RegistrarGeracao,
  ResultadoPersistencia,
} from "./retrospectiva-geracoes-core";

/** Registrar do batch: a MESMA porta de escrita do persistir abaixo,
 *  exposta para o job do lote reusar sem duplicar a chamada da RPC. */
export function registrarGeracaoBatch(): RegistrarGeracao {
  const admin = createAdminClient();
  return async (entrada) => {
    const { data, error } = await admin.rpc("retrospectiva_geracao_registrar", {
      p_leitor: entrada.leitor,
      p_papel: entrada.papel,
      p_edicao_key: entrada.edicaoKey,
      p_versao: 1,
      p_fontes_hash: entrada.fontesHash,
      p_fatos: entrada.fatos,
      p_montagem: entrada.montagem,
      p_gerado_em: entrada.geradoEm,
      p_forcar: false,
    });
    if (error) return { erro: error.message };
    return { id: (data as string | null) ?? null };
  };
}

/** Batch real: registra rascunhos via RPC com o client service_role — o
 *  papel do batch no banco. A construção do universo de leitores é do job
 *  (F16); aqui entram os pares já montados. */
export async function persistirRascunhosRetrospectiva(
  pares: readonly RetroDryRunPar[],
  opcoes?: { geradoEm?: string },
): Promise<ResultadoPersistencia[]> {
  return persistirRascunhosComRegistrar(pares, registrarGeracaoBatch(), opcoes);
}

// ============================================================================
// Leituras por papel
// ============================================================================

/** Fila única mista da coordenação: rascunho+revisada de jovem e mentor
 *  juntos. A view já trava o papel no banco; aqui só ordenamos — alertas
 *  (checklist reprovado) primeiro, como manda o C3. */
export async function lerFilaRetrospectivas(): Promise<FilaRetrospectivaItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("retrospectiva_fila_coordenacao")
    .select(
      "id, leitor_profile_id, papel_leitura, edicao_key, versao, fontes_hash, fatos_snapshot, montagem_cenas, estado, gerado_em, criado_em, leitor_nome",
    )
    .order("criado_em", { ascending: true });
  if (error || !data) return [];
  const itens = data as unknown as FilaRetrospectivaItem[];
  const alertas = (item: FilaRetrospectivaItem) => {
    const montagem = item.montagem_cenas as { checklist?: { ok: boolean }[] };
    return (montagem?.checklist ?? []).filter((entry) => !entry.ok).length;
  };
  return itens.sort((a, b) => alertas(b) - alertas(a));
}

/** Versões anteriores da mesma edição — o diff da fila compara contra a
 *  publicada mais alta quando versao > 1. */
export async function lerVersaoPublicadaDaEdicao(
  leitor: string,
  papel: string,
  edicaoKey: string,
): Promise<{ versao: number; montagem_cenas: Json; fontes_hash: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("retrospectiva_versoes_coordenacao")
    .select("versao, montagem_cenas, fontes_hash")
    .eq("leitor_profile_id", leitor)
    .eq("papel_leitura", papel)
    .eq("edicao_key", edicaoKey)
    .eq("estado", "publicada")
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as { versao: number; montagem_cenas: Json; fontes_hash: string };
}

/** Entrega ao leitor final: a publicada mais alta DELE, do papel dele. A
 *  view é a fronteira de privacidade — rascunho/revisada/rejeitada nem
 *  chegam a existir neste recorte, por construção do banco. */
export async function lerPublicadaDoLeitor(
  papel: "jovem" | "mentor",
): Promise<{ montagem_cenas: Json; versao: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("retrospectiva_publicada_leitor")
    .select("montagem_cenas, versao")
    .eq("papel_leitura", papel)
    .order("versao", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as { montagem_cenas: Json; versao: number };
}
