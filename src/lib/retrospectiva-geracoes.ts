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
  MOTIVO_REGENERACAO,
  persistirRascunhosComRegistrar,
  type FilaRetrospectivaItem,
  type RegistrarGeracao,
  type ResultadoPersistencia,
} from "./retrospectiva-geracoes-core";
import {
  consolidarUltimaVersaoPorEdicao,
  type EstadoItemFila,
  type VersaoCoordenacaoBruta,
} from "./retrospectiva-fila-progresso";
import type { RetroDryRunPar } from "./retrospectiva-dry-run";
import type { Json } from "./database.types";

// re-exporta o núcleo para os consumidores server-side existentes (actions,
// página da fila, testes) sem que cada um precise conhecer o split
export {
  MOTIVO_REGENERACAO,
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
 *  exposta para o job do lote reusar sem duplicar a chamada da RPC.
 *
 *  Sem `forcar`, a RPC ignora a edição cuja versão mais recente tem a
 *  mesma hash de fatos. A exceção é a versão rejeitada com o motivo da
 *  regeneração (tecla G): aí o registrar repete a chamada forçando, senão
 *  "regenerar" nunca refaria nada enquanto os fatos não mudassem.
 *  Com `forcar` (botão "Regenerar todas"), toda edição ganha versão nova. */
export function registrarGeracaoBatch(
  opcoes: { forcar?: boolean } = {},
): RegistrarGeracao {
  const admin = createAdminClient();
  const forcarTudo = opcoes.forcar === true;
  const registrar = (
    entrada: Parameters<RegistrarGeracao>[0],
    forcar: boolean,
  ) =>
    admin.rpc("retrospectiva_geracao_registrar", {
      p_leitor: entrada.leitor,
      p_papel: entrada.papel,
      p_edicao_key: entrada.edicaoKey,
      p_versao: 1,
      p_fontes_hash: entrada.fontesHash,
      p_fatos: entrada.fatos,
      p_montagem: entrada.montagem,
      p_gerado_em: entrada.geradoEm,
      p_forcar: forcar,
    });
  return async (entrada) => {
    const { data, error } = await registrar(entrada, forcarTudo);
    if (error) return { erro: error.message };
    const id = (data as string | null) ?? null;
    if (id || forcarTudo) return { id };

    const { data: recente, error: erroLeitura } = await admin
      .from("retrospectiva_geracoes")
      .select("estado, motivo_rejeicao")
      .eq("leitor_profile_id", entrada.leitor)
      .eq("papel_leitura", entrada.papel)
      .eq("edicao_key", entrada.edicaoKey)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (erroLeitura) return { erro: erroLeitura.message };
    if (
      recente?.estado !== "rejeitada" ||
      recente.motivo_rejeicao !== MOTIVO_REGENERACAO
    ) {
      return { id: null };
    }
    const forcada = await registrar(entrada, true);
    if (forcada.error) return { erro: forcada.error.message };
    return { id: (forcada.data as string | null) ?? null };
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

/** Fila única mista da coordenação: última versão de cada edição (rascunho,
 *  revisada, publicada e rejeitada) para preservar o progresso real da sessão
 *  após decisões e recarregamentos. As views já travam o papel no banco;
 *  alertas (checklist reprovado) vêm primeiro em ordem determinística. */
export async function lerFilaRetrospectivas(): Promise<FilaRetrospectivaItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("retrospectiva_versoes_coordenacao")
    .select(
      "id, leitor_profile_id, papel_leitura, edicao_key, versao, fontes_hash, fatos_snapshot, montagem_cenas, estado, motivo_rejeicao, gerado_em, criado_em",
    )
    .order("versao", { ascending: false });
  if (error || !data || data.length === 0) return [];

  const brutas: VersaoCoordenacaoBruta[] = [];
  for (const row of data) {
    if (
      !row.id ||
      !row.leitor_profile_id ||
      !row.edicao_key ||
      row.versao == null ||
      !row.fontes_hash ||
      !row.fatos_snapshot ||
      !row.montagem_cenas ||
      !row.gerado_em ||
      !row.criado_em ||
      (row.papel_leitura !== "jovem" && row.papel_leitura !== "mentor") ||
      (row.estado !== "rascunho" &&
        row.estado !== "revisada" &&
        row.estado !== "publicada" &&
        row.estado !== "rejeitada")
    ) {
      continue;
    }
    brutas.push({
      id: row.id,
      leitor_profile_id: row.leitor_profile_id,
      papel_leitura: row.papel_leitura,
      edicao_key: row.edicao_key,
      versao: row.versao,
      fontes_hash: row.fontes_hash,
      fatos_snapshot: row.fatos_snapshot,
      montagem_cenas: row.montagem_cenas,
      estado: row.estado as EstadoItemFila,
      motivo_rejeicao: row.motivo_rejeicao ?? null,
      gerado_em: row.gerado_em,
      criado_em: row.criado_em,
    });
  }

  const consolidadas = consolidarUltimaVersaoPorEdicao(brutas);
  if (consolidadas.length === 0) return [];

  const profileIds = Array.from(
    new Set(consolidadas.map((item) => item.leitor_profile_id)),
  );
  const geracaoIds = consolidadas.map((item) => item.id);

  const [{ data: perfis }, { data: eventosOmissao }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, nome, nome_social")
      .in("id", profileIds),
    supabase
      .from("retrospectiva_eventos_coordenacao")
      .select("geracao_id")
      .eq("tipo", "omissao_conector")
      .in("geracao_id", geracaoIds),
  ]);

  const nomesPorId = new Map<string, string>();
  for (const perfil of perfis ?? []) {
    const nome = perfil.nome_social || perfil.nome;
    if (perfil.id && nome) nomesPorId.set(perfil.id, nome);
  }
  const omitidas = new Set<string>();
  for (const ev of eventosOmissao ?? []) {
    if (ev.geracao_id) omitidas.add(ev.geracao_id);
  }

  return consolidadas.map((item) => ({
    ...item,
    leitor_nome: nomesPorId.get(item.leitor_profile_id) ?? null,
    conectorOmitido: omitidas.has(item.id),
  }));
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
