// Universo elegível do lote F16 + recorte em chunks com cursor.
// Mora no servidor (service_role via createAdminClient): é a ÚNICA leitura
// ampla do lote — perfil ativo + duplas/encontros pelo gate puro que já
// libera as telas. A carga de cada pessoa continua sob a RLS dela (ver
// jobs-retrospectiva.ts); aqui nenhum dado de conteúdo é lido.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "./supabase/admin";
import type { PessoaElegivelLote } from "./retrospectiva-lote";
import {
  retroLiberadaParaPessoa,
  type JornadaGateRetrospectiva,
} from "./retrospectiva-gate";

export const LIMITE_CHUNK_PADRAO = 25;
export const LIMITE_CHUNK_MAXIMO = 200;

export function normalizarLimiteChunk(valor: unknown): number {
  const n =
    typeof valor === "number"
      ? valor
      : typeof valor === "string"
        ? Number.parseInt(valor, 10)
        : Number.NaN;
  if (!Number.isFinite(n) || n < 1) return LIMITE_CHUNK_PADRAO;
  return Math.min(Math.floor(n), LIMITE_CHUNK_MAXIMO);
}

/** Fatia determinística do universo ordenado: cursor é o pessoaId do último
 *  processado na chamada anterior (null = começo). Retomar = repetir a
 *  chamada com o proximoCursor devolvido — idempotência mora no registrar. */
export function recortarChunk(
  pessoas: readonly PessoaElegivelLote[],
  cursor: string | null,
  limite: number,
): { chunk: PessoaElegivelLote[]; proximoCursor: string | null } {
  const ordenadas = [...pessoas].sort((a, b) =>
    a.pessoaId.localeCompare(b.pessoaId),
  );
  const inicio = cursor
    ? ordenadas.findIndex((p) => p.pessoaId > cursor)
    : 0;
  const resto = inicio < 0 ? [] : ordenadas.slice(inicio);
  const chunk = resto.slice(0, limite);
  return {
    chunk,
    proximoCursor:
      resto.length > chunk.length && chunk.length > 0
        ? chunk[chunk.length - 1].pessoaId
        : null,
  };
}

/** Leitores elegíveis pelo gate por pessoa, jovens e mentores juntos, em
 *  ordem estável de id (base do cursor). Mesma leitura que o script
 *  original fazia — agora server-side, atrás do bearer do job. */
export async function montarUniversoElegivel(
  admin: SupabaseClient = createAdminClient(),
): Promise<PessoaElegivelLote[]> {
  const { data: perfis, error: ePerfis } = await admin
    .from("profiles")
    .select("id, role, ativo")
    .eq("ativo", true)
    .in("role", ["mentorado", "mentor_dpp", "mentor_especialista"]);
  if (ePerfis) throw new Error(`universo: falha ao listar perfis (${ePerfis.message})`);

  const universo: PessoaElegivelLote[] = [];
  for (const perfil of perfis ?? []) {
    const papel = perfil.role === "mentorado" ? "jovem" : "mentor";
    const coluna = papel === "jovem" ? "mentorado_id" : "mentor_id";
    const { data: duplas, error: eDuplas } = await admin
      .from("duplas")
      .select(
        "trilha, status, iniciada_em, encerrada_em, encontros(numero, status)",
      )
      .eq(coluna, perfil.id);
    if (eDuplas) throw new Error(`universo: falha ao listar duplas (${eDuplas.message})`);
    const jornadas: JornadaGateRetrospectiva[] = (duplas ?? []).map((d) => ({
      trilha: d.trilha,
      status: d.status,
      iniciada_em: d.iniciada_em,
      encerrada_em: d.encerrada_em,
      encontros: d.encontros ?? [],
    }));
    if (retroLiberadaParaPessoa(jornadas)) {
      universo.push({ pessoaId: perfil.id, papel });
    }
  }
  return universo.sort((a, b) => a.pessoaId.localeCompare(b.pessoaId));
}
