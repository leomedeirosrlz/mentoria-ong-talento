// Job do lote F16 (manual-first): monta rascunhos da retrospectiva
// agregada por chunk, sob o bearer CRON_SECRET do tick — NUNCA no run
// diário automático (registrado como job one-shot no tick, fora do run
// completo). Dry-run é o modo padrão; persistir exige confirm=1 E a env
// RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy (janela aberta pelo lead).
//
// Credenciais: service_role só aqui no servidor (universo + RPC de
// registro). A carga de cada pessoa usa sessão efêmera dela mesma
// (comSessaoEfemera), descartada ao fim da carga — nada fica em cache
// entre leitores. Resultado devolve SÓ contadores: nenhum nome ou id de
// leitor sai deste módulo (o cursor é opaco para quem chama, mas é um id
// de perfil — por isso ele só volta no canal autenticado do job, nunca
// em log; o log do tick imprime o resultado do job inteiro, então o
// runner real não inclui o cursor no JobResult — ver rodarRetrospectivaRascunhos).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { JobContext, JobResult } from "./jobs";
import { createAdminClient } from "./supabase/admin";
import { comSessaoEfemera } from "./ia/impersonar";
import {
  carregarRetroJovem,
  carregarRetroMentor,
  type RetroCarga,
} from "./retrospectiva-carga";
import {
  executarLoteRetrospectiva,
  montarParesDoUniverso,
  type CarregadorAnexosPessoa,
  type CarregadorIaConfig,
  type CarregadorNotasPessoa,
  type PessoaElegivelLote,
} from "./retrospectiva-lote";
import { getIaConfig } from "./ia/config";
import type { AnexosDaDupla } from "./retrospectiva-anexos-ia";
import type { NotasDaDupla } from "./retrospectiva-notas-ia";
import {
  normalizarLimiteChunk,
  montarUniversoElegivel,
  recortarChunk,
} from "./retrospectiva-lote-universo";
import { registrarGeracaoBatch } from "./retrospectiva-geracoes";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";

export type ModoLoteRetrospectiva = "dry-run" | "persistir";

export interface ContadoresChunkRetrospectiva {
  elegiveis: number;
  processados: number;
  comCarga: number;
  semCarga: number;
  falhasMint: number;
  falhasCarga: number;
  rascunhosOk: number;
  versaoCriada: number;
  semAlteracao: number;
  falhasEscrita: number;
}

export interface ResultadoChunkRetrospectiva {
  ok: boolean;
  modo: ModoLoteRetrospectiva;
  contadores: ContadoresChunkRetrospectiva;
  proximoCursor: string | null;
  erro?: string;
}

export interface DependenciasChunkRetrospectiva {
  montarUniverso: () => Promise<readonly PessoaElegivelLote[]>;
  carregarCargaPessoa: (
    pessoa: PessoaElegivelLote,
  ) => Promise<RetroCarga | null>;
  registrar?: RegistrarGeracao;
  /** Notas internas do mentor para o resumo por modelo (só com
   *  RETROSPECTIVA_NOTAS_IA=1; o lote nem chama sem a flag). */
  carregarNotasPessoa?: CarregadorNotasPessoa;
  /** Anexos PDF do mentor para o "como foi o ano" (só com
   *  RETROSPECTIVA_ANEXOS_IA=1; o lote nem chama sem a flag). */
  carregarAnexosPessoa?: CarregadorAnexosPessoa;
  /** Config viva da IA para o tier forte do resumo-notas (mesmo loader
   *  da Liza). O lote carrega uma vez; sem ele, o resumo fica no piso. */
  carregarIaConfig?: CarregadorIaConfig;
}

const CONTADORES_ZERADOS: ContadoresChunkRetrospectiva = {
  elegiveis: 0,
  processados: 0,
  comCarga: 0,
  semCarga: 0,
  falhasMint: 0,
  falhasCarga: 0,
  rascunhosOk: 0,
  versaoCriada: 0,
  semAlteracao: 0,
  falhasEscrita: 0,
};

/** Um chunk completo: universo → recorte → cargas (erro isolado por
 *  pessoa, mint falhou separado de sem-carga) → dry-run/persistência pelo
 *  núcleo testado de retrospectiva-lote.ts. */
export async function executarChunkRetrospectiva(
  opcoes: {
    modo: ModoLoteRetrospectiva;
    cursor?: string | null;
    limite?: number;
    geradoEm?: string;
  },
  deps: DependenciasChunkRetrospectiva,
): Promise<ResultadoChunkRetrospectiva> {
  const contadores: ContadoresChunkRetrospectiva = { ...CONTADORES_ZERADOS };
  const universo = await deps.montarUniverso();
  contadores.elegiveis = universo.length;
  const { chunk, proximoCursor } = recortarChunk(
    universo,
    opcoes.cursor ?? null,
    normalizarLimiteChunk(opcoes.limite),
  );
  contadores.processados = chunk.length;

  const pares = await montarParesDoUniverso(chunk, async (pessoa) => {
    try {
      return await deps.carregarCargaPessoa(pessoa);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.startsWith("sessao_efemera:")) contadores.falhasMint += 1;
      else contadores.falhasCarga += 1;
      return null;
    }
  });
  contadores.comCarga = pares.filter((p) => p.carga !== null).length;
  contadores.semCarga =
    pares.length -
    contadores.comCarga -
    contadores.falhasMint -
    contadores.falhasCarga;

  const resultado = await executarLoteRetrospectiva(pares, {
    persistir: opcoes.modo === "persistir",
    registrar: deps.registrar,
    geradoEm: opcoes.geradoEm,
    carregarNotas: deps.carregarNotasPessoa,
    carregarAnexos: deps.carregarAnexosPessoa,
    carregarIaConfig: deps.carregarIaConfig,
  });
  contadores.rascunhosOk = resultado.dryRun.filter((d) => d.ok).length;
  for (const r of resultado.persistencia ?? []) {
    if (r.ok && r.versaoCriada) contadores.versaoCriada += 1;
    else if (r.ok) contadores.semAlteracao += 1;
    else if (!r.erro.startsWith("sem carga")) contadores.falhasEscrita += 1;
  }
  return { ok: true, modo: opcoes.modo, contadores, proximoCursor };
}

/** Carga real de UMA pessoa: resolve o user_id do perfil (a sessão é do
 *  auth.users, o universo é profiles.id) e carrega sob a sessão efêmera
 *  dela. Sem user_id = mint impossível, contado como falha de mint. */
export async function carregarCargaPessoaReal(
  pessoa: PessoaElegivelLote,
  admin: SupabaseClient = createAdminClient(),
): Promise<RetroCarga | null> {
  const { data: perfil, error } = await admin
    .from("profiles")
    .select("user_id")
    .eq("id", pessoa.pessoaId)
    .maybeSingle();
  if (error || !perfil?.user_id) {
    throw new Error("sessao_efemera: mint falhou");
  }
  return comSessaoEfemera(perfil.user_id, (cliente) =>
    pessoa.papel === "jovem"
      ? carregarRetroJovem({ cliente })
      : carregarRetroMentor({ cliente }),
  );
}

/** Notas do mentor sob a sessão efêmera dele, descartada ao fim da leitura.
 *  Só mentor: a jovem não tem notas internas no recorte dela. */
export async function carregarNotasPessoaReal(
  pessoa: PessoaElegivelLote,
  admin: SupabaseClient = createAdminClient(),
): Promise<readonly NotasDaDupla[] | null> {
  if (pessoa.papel !== "mentor") return null;
  const { data: perfil, error } = await admin
    .from("profiles")
    .select("user_id")
    .eq("id", pessoa.pessoaId)
    .maybeSingle();
  if (error || !perfil?.user_id) return null;
  const { carregarNotasDoMentor } = await import("./retrospectiva-notas-ia-server");
  return comSessaoEfemera(perfil.user_id, (cliente) =>
    carregarNotasDoMentor(cliente),
  );
}

/** Anexos PDF do mentor sob a sessão efêmera dele, descartada ao fim da
 *  leitura. Só mentor: a edição do jovem nunca recebe insumo de anexo. */
export async function carregarAnexosPessoaReal(
  pessoa: PessoaElegivelLote,
  admin: SupabaseClient = createAdminClient(),
): Promise<readonly AnexosDaDupla[] | null> {
  if (pessoa.papel !== "mentor") return null;
  const { data: perfil, error } = await admin
    .from("profiles")
    .select("user_id")
    .eq("id", pessoa.pessoaId)
    .maybeSingle();
  if (error || !perfil?.user_id) return null;
  const { carregarAnexosDoMentor } = await import("./retrospectiva-anexos-ia-server");
  return comSessaoEfemera(perfil.user_id, (cliente) =>
    carregarAnexosDoMentor(cliente),
  );
}

export const ERRO_PERSISTIR_RECUSADO =
  "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy";

export const DEPS_REAIS_LOTE: DependenciasChunkRetrospectiva = {
  montarUniverso: () => montarUniversoElegivel(),
  carregarCargaPessoa: (p) => carregarCargaPessoaReal(p),
  carregarNotasPessoa: (p) => carregarNotasPessoaReal(p),
  carregarAnexosPessoa: (p) => carregarAnexosPessoaReal(p),
  carregarIaConfig: () => getIaConfig(createAdminClient()),
};

/** Núcleo pelo contexto do tick: gate de persistência + chunk completo
 *  (com cursor, para a rota dedicada devolver ao disparador). Persistir
 *  sem as duas chaves é recusa fail-closed — nada roda, nem dry-run
 *  disfarçado. */
export async function executarChunkPeloContexto(
  ctx: JobContext,
  deps: DependenciasChunkRetrospectiva = DEPS_REAIS_LOTE,
): Promise<ResultadoChunkRetrospectiva> {
  const modo: ModoLoteRetrospectiva =
    ctx.modo === "persistir" ? "persistir" : "dry-run";
  if (modo === "persistir") {
    const janelaAberta = process.env.RETROSPECTIVA_LOTE_PERSISTIR === "1";
    if (!ctx.confirm || !janelaAberta) {
      return {
        ok: false,
        modo,
        contadores: { ...CONTADORES_ZERADOS },
        proximoCursor: null,
        erro: ERRO_PERSISTIR_RECUSADO,
      };
    }
  }
  return executarChunkRetrospectiva(
    { modo, cursor: ctx.cursor ?? null, limite: ctx.limite },
    {
      ...deps,
      registrar:
        modo === "persistir"
          ? (deps.registrar ?? registrarGeracaoBatch())
          : deps.registrar,
    },
  );
}

/** Runner no padrão JobResult do tick. O JobResult NÃO carrega o cursor
 *  (o log do tick imprime o resultado inteiro; cursor é id de perfil e
 *  só circula na resposta autenticada da rota dedicada). */
export async function rodarRetrospectivaRascunhos(
  ctx: JobContext,
  deps: DependenciasChunkRetrospectiva = DEPS_REAIS_LOTE,
): Promise<JobResult> {
  try {
    const r = await executarChunkPeloContexto(ctx, deps);
    if (!r.ok) return { ok: false, error: r.erro, modo: r.modo, contadores: r.contadores };
    return { ok: true, modo: r.modo, contadores: r.contadores };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "falha desconhecida",
    };
  }
}
