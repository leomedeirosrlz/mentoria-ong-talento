// Persistência versionada das edições agregadas (Fatia E3 / F14-F16 /
// C2-C3). O dry-run da E2 monta rascunhos em memória; este módulo é a
// ponte que grava esses rascunhos em retrospectiva_geracoes via RPC —
// nunca SQL direto — e lê de volta os recortes por papel.
//
// Desenho em duas camadas, como o resto da engine:
//   · núcleo PURO (persistirRascunhosComRegistrar) recebe a função de
//     registro por injeção — o teste cobre versionamento, no-op por hash,
//     erro isolado e omissão sem tocar em banco;
//   · wiring fino (persistirRascunhosRetrospectiva, lerFila*, ações) usa
//     o client real — admin pro batch (service_role, papel do batch) e o
//     autenticado pra fila/leitor, onde a RLS das views filtra por papel.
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
  montarRascunhoDryRun,
  type RetroDryRunPar,
  type RetroDryRunRascunho,
} from "./retrospectiva-dry-run";
import { montarEntradaDaCarga } from "./retrospectiva-edicao-cenas";
import { CONECTOR_FALLBACK_NEUTRO } from "./retrospectiva-biblioteca-v7";
import type { CenaSpec } from "./retrospectiva-edicao-cenas";
import type { Json } from "./database.types";

// ============================================================================
// Núcleo puro
// ============================================================================

/** O jsonb de montagem persistido: a sequência renderizável final (o que a
 *  prévia fiel e a entrega ao leitor consomem sem reprocessar nada) mais a
 *  trilha auditável — origem por conector, omissões, supressões, checklist
 *  e copy por capítulo. */
export type MontagemPersistida = {
  sequencia: CenaSpec[];
  conectores: RetroDryRunRascunho["conectores"];
  omissoesConectores: RetroDryRunRascunho["omissoesConectores"];
  cenasSuprimidas: RetroDryRunRascunho["cenasSuprimidas"];
  omissoesCopy: RetroDryRunRascunho["omissoesCopy"];
  copyPorCapitulo: RetroDryRunRascunho["copyPorCapitulo"];
  checklist: RetroDryRunRascunho["checklist"];
  slotsPendentes: string[];
};

export function montagemDoRascunho(
  rascunho: RetroDryRunRascunho,
): MontagemPersistida {
  return {
    sequencia: rascunho.sequencia,
    conectores: rascunho.conectores,
    omissoesConectores: rascunho.omissoesConectores,
    cenasSuprimidas: rascunho.cenasSuprimidas,
    omissoesCopy: rascunho.omissoesCopy,
    copyPorCapitulo: rascunho.copyPorCapitulo,
    checklist: rascunho.checklist,
    slotsPendentes: rascunho.slotsPendentes,
  };
}

/** Snapshot factual congelado da montagem — a inspeção da fila rastreia
 *  cada número à variável de origem por aqui, e o diff contra a versão
 *  anterior compara fatos, não texto solto. */
export function fatosSnapshotDaCarga(
  carga: NonNullable<RetroDryRunPar["carga"]>,
  geradoEm: string,
): Json {
  const entrada = montarEntradaDaCarga(carga, geradoEm);
  return JSON.parse(
    JSON.stringify({ fatos: entrada.fatos, edicao_key: entrada.edicao_key }),
  ) as Json;
}

/** Assinatura da RPC no banco — injetada no núcleo puro. Devolve o id da
 *  versão criada ou null no no-op de mesma hash. */
export type RegistrarGeracao = (entrada: {
  leitor: string;
  papel: string;
  edicaoKey: string;
  fontesHash: string;
  fatos: Json;
  montagem: Json;
  geradoEm: string;
}) => Promise<{ id: string | null } | { erro: string }>;

export type ResultadoPersistencia =
  | {
      ok: true;
      pessoaId: string;
      papel: string;
      edicaoKey: string;
      versaoCriada: boolean;
    }
  | { ok: false; pessoaId: string; papel: string; erro: string };

/** Núcleo puro da persistência: monta o rascunho de cada par com o MESMO
 *  carimbo (determinismo dentro do lote) e registra via função injetada.
 *  Erro de um par nunca derruba o lote — mesmo contrato do dry-run, porque
 *  uma edição quebrada não pode impedir a revisão das outras. */
export async function persistirRascunhosComRegistrar(
  pares: readonly RetroDryRunPar[],
  registrar: RegistrarGeracao,
  opcoes?: { geradoEm?: string },
): Promise<ResultadoPersistencia[]> {
  const geradoEm = opcoes?.geradoEm ?? new Date().toISOString();
  const resultados: ResultadoPersistencia[] = [];
  for (const par of pares) {
    if (!par.carga) {
      resultados.push({
        ok: false,
        pessoaId: par.pessoaId,
        papel: par.papel,
        erro: "sem carga — leitor sem acesso ou sem encontros elegíveis",
      });
      continue;
    }
    try {
      const rascunho = montarRascunhoDryRun(par, { geradoEm });
      const fatos = fatosSnapshotDaCarga(par.carga, geradoEm);
      const montagem = JSON.parse(
        JSON.stringify(montagemDoRascunho(rascunho)),
      ) as Json;
      const resposta = await registrar({
        leitor: par.pessoaId,
        papel: par.papel,
        edicaoKey: rascunho.edicao_key,
        fontesHash: rascunho.fontes_hash,
        fatos,
        montagem,
        geradoEm,
      });
      if ("erro" in resposta) {
        resultados.push({
          ok: false,
          pessoaId: par.pessoaId,
          papel: par.papel,
          erro: resposta.erro,
        });
      } else {
        resultados.push({
          ok: true,
          pessoaId: par.pessoaId,
          papel: par.papel,
          edicaoKey: rascunho.edicao_key,
          versaoCriada: resposta.id !== null,
        });
      }
    } catch (erro) {
      resultados.push({
        ok: false,
        pessoaId: par.pessoaId,
        papel: par.papel,
        erro: erro instanceof Error ? erro.message : "falha desconhecida",
      });
    }
  }
  return resultados;
}

/** Omissão manual de conector na fila (C3 item 5): o texto da junção vira
 *  o neutro da biblioteca — nunca buraco na frase — e a origem passa a
 *  registrar o neutro com fallback, pra prévia mostrar o que aconteceu.
 *  Puro: a action valida estado no banco e a RPC audita no ledger. */
export function omitirConectorNaMontagem(
  montagem: MontagemPersistida,
  chaveConector: string,
): MontagemPersistida | null {
  // chave canônica da cena conector no adaptador: conector:{cap}:{junção}
  const sequencia = montagem.sequencia.map((cena) => {
    if (cena.tipo !== "conector" || cena.chave !== chaveConector) return cena;
    return {
      ...cena,
      texto: CONECTOR_FALLBACK_NEUTRO.texto,
      bibliotecaId: CONECTOR_FALLBACK_NEUTRO.id,
    };
  });
  const mudou = sequencia.some(
    (cena, indice) => cena !== montagem.sequencia[indice],
  );
  if (!mudou) return null;
  const alvo = chaveConector.replace(/^conector:/, "");
  const conectores = montagem.conectores.map((conector) => {
    if (`${conector.indiceCapitulo}:${conector.juncao}` !== alvo) {
      return conector;
    }
    return {
      ...conector,
      texto: CONECTOR_FALLBACK_NEUTRO.texto,
      bibliotecaId: CONECTOR_FALLBACK_NEUTRO.id,
      origem: CONECTOR_FALLBACK_NEUTRO.id,
      fallback: true,
    };
  });
  return { ...montagem, sequencia, conectores };
}

/** Diff compacto de duas montagens persistidas: compara texto a texto por
 *  chave de cena — o que mudou de verdade entre versões, sem ruído de
 *  formatação. Alimenta o painel "versão n contra a publicada" da fila. */
export function diffMontagens(
  atual: MontagemPersistida,
  anterior: MontagemPersistida,
): { total: number; mudadas: number; novas: number; sumidas: number } {
  const mapaAnterior = new Map(anterior.sequencia.map((c) => [c.chave, c]));
  const mapaAtual = new Map(atual.sequencia.map((c) => [c.chave, c]));
  let mudadas = 0;
  let novas = 0;
  for (const [chave, cena] of mapaAtual) {
    const antes = mapaAnterior.get(chave);
    if (!antes) novas += 1;
    else if (JSON.stringify(antes) !== JSON.stringify(cena)) mudadas += 1;
  }
  const sumidas = [...mapaAnterior.keys()].filter(
    (c) => !mapaAtual.has(c),
  ).length;
  return { total: mapaAtual.size, mudadas, novas, sumidas };
}

// ============================================================================
// Wiring de banco
// ============================================================================

/** Batch real: registra rascunhos via RPC com o client service_role — o
 *  papel do batch no banco. A construção do universo de leitores é do job
 *  (F16); aqui entram os pares já montados. */
export async function persistirRascunhosRetrospectiva(
  pares: readonly RetroDryRunPar[],
  opcoes?: { geradoEm?: string },
): Promise<ResultadoPersistencia[]> {
  const admin = createAdminClient();
  const registrar: RegistrarGeracao = async (entrada) => {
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
  return persistirRascunhosComRegistrar(pares, registrar, opcoes);
}

// ============================================================================
// Leituras por papel
// ============================================================================

export type FilaRetrospectivaItem = {
  id: string;
  leitor_profile_id: string;
  papel_leitura: "jovem" | "mentor";
  edicao_key: string;
  versao: number;
  fontes_hash: string;
  fatos_snapshot: Json;
  montagem_cenas: Json;
  estado: "rascunho" | "revisada";
  gerado_em: string;
  criado_em: string;
  leitor_nome: string | null;
};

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
