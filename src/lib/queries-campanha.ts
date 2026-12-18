import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  calcularProgressoKitCompletoJovem,
  estadoKitCompletoAdulto,
  type EstadoKitCompletoAdultoInput,
  type ProgressoKitCompletoJovem,
} from "./campanha";
import type { DuplaRegularizacao } from "./types";

/** Overlay operacional da 031: fonte autorizada é `anistia_cobertura` /
 *  `anistia_numeros_cobertos`, nunca a tabela de regularizações nem texto
 *  livre. Ele alimenta semáforo, agenda, lembretes e leitores da trilha. */
export type OverlayOperacionalCampanha = {
  duplaId: string;
  numeros: number[];
  d0Em: string | null;
};

type RowOverlay = {
  dupla_id: string;
  numeros: number[] | null;
  d0_em: string | null;
};

/** Mapa puro do overlay operacional. A presença de `d0_em` não é efeito de
 *  kit: serve só como referência temporal do snapshot. */
export function overlayOperacionalMap(
  rows: readonly RowOverlay[]
): Map<string, OverlayOperacionalCampanha> {
  return new Map(
    rows.map((row) => [
      row.dupla_id,
      {
        duplaId: row.dupla_id,
        numeros: [...new Set((row.numeros ?? []).map(Number))].sort((a, b) => a - b),
        d0Em: row.d0_em,
      },
    ])
  );
}

type ComRegularizacao = {
  id: string;
  regularizacao?: DuplaRegularizacao | null;
};

/** Aplica só números/estado neutro. Como a função SQL já filtra anuladas e
 *  revogadas, a projeção viva não carrega autor, motivo, resumo nem combinado. */
export function aplicarOverlayOperacional<T extends ComRegularizacao>(
  duplas: readonly T[],
  overlay: ReadonlyMap<string, OverlayOperacionalCampanha>
): T[] {
  return duplas.map((dupla) => {
    const cobertura = overlay.get(dupla.id);
    return {
      ...dupla,
      regularizacao:
        cobertura && cobertura.numeros.length > 0
          ? { numeros: cobertura.numeros, anulada_em: null }
          : null,
    };
  });
}

/** Lê o overlay operacional em lote com o cliente autenticado do request.
 *  A RPC em lote filtra no banco as duplas fora do papel chamador — inclusive
 *  supervisão, que recebe só números/d0 das duplas supervisionadas. */
async function buscarOverlayOperacional(
  duplaIds: readonly string[],
  cliente?: SupabaseClient
): Promise<Map<string, OverlayOperacionalCampanha>> {
  const ids = [...new Set(duplaIds)].filter(Boolean).sort();
  if (ids.length === 0) return new Map();
  const supabase = cliente ?? (await createClient());
  const { data, error } = await supabase.rpc("anistia_cobertura", {
    p_duplas: ids,
  });
  if (error) throw error;
  return overlayOperacionalMap((data ?? []) as RowOverlay[]);
}

/** Adiciona `regularizacao` às duplas já escopadas pela RLS da query de
 *  domínio. Falha da leitura propaga: omitir o overlay faria a operação
 *  parecer mais atrasada do que está. */
export async function anexarOverlayOperacional<T extends ComRegularizacao>(
  duplas: readonly T[],
  cliente?: SupabaseClient
): Promise<T[]> {
  return aplicarOverlayOperacional(
    duplas,
    await buscarOverlayOperacional(duplas.map((dupla) => dupla.id), cliente)
  );
}

/** Recorte público da campanha legível por qualquer autenticado. */
export const getCampanhas = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campanhas")
    .select("id, inicio, fim, ativa, d0_em, entrega_liberada_em, regra_versao, superficies, ultima_consolidacao_em")
    .order("inicio", { ascending: false });
  if (error) throw error;
  return data ?? [];
});

/** Linha do próprio participante, já recortada pela view security barrier. */
export const getCampanhaParticipanteProprio = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campanha_participante_proprio")
    .select("*")
    .order("campanha_id", { ascending: false });
  if (error) throw error;
  return data ?? [];
});

/** Prévia autorizada da regularização da própria dupla (mentor/coordenação). */
export async function getCampanhaAnistiaPrevia(duplaId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campanha_anistia_previa", {
    p_dupla: duplaId,
  });
  if (error) throw error;
  return data?.[0] ?? null;
}

export type AnulacaoRegularizacaoCampanha = {
  anuladaEm?: string | null;
  observacao?: string | null;
};

export type StatusAnistiaCampanha = {
  status: "nenhuma" | "viva" | "anulada";
  anuladaEm: string | null;
};

const STATUS_ANISTIA_VALIDOS = new Set(["nenhuma", "viva", "anulada"]);

/** Consulta o estado mínimo de regularização da dupla na campanha de envio
 *  via RPC `campanha_anistia_status(p_dupla)` (0253).
 *  - Resolve autorização server-side pelo mentor atual da dupla DPP ou
 *    coordenação (cobre troca de mentor).
 *  - Nunca lê nem expõe resumo, combinado, autor ou motivo (`observacao`
 *    fica sempre ausente).
 *  - Falha fechado em erro da RPC ou payload malformado. */
export async function getCampanhaAnistiaStatus(
  duplaId: string
): Promise<StatusAnistiaCampanha> {
  const supabase = await createClient();
  const { data, error } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: { p_dupla: string }
    ) => Promise<{ data: unknown; error: { message: string } | null }>
  )("campanha_anistia_status", { p_dupla: duplaId });

  if (error) throw error;
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("campanha_anistia_status retornou payload inválido.");
  }

  const bruto = data as { status?: unknown; anulada_em?: unknown };
  if (typeof bruto.status !== "string" || !STATUS_ANISTIA_VALIDOS.has(bruto.status)) {
    throw new Error("campanha_anistia_status retornou status inválido.");
  }
  const status = bruto.status as StatusAnistiaCampanha["status"];

  if (status === "anulada") {
    if (bruto.anulada_em != null && typeof bruto.anulada_em !== "string") {
      throw new Error("campanha_anistia_status retornou anulada_em inválido.");
    }
    return {
      status,
      anuladaEm: typeof bruto.anulada_em === "string" ? bruto.anulada_em : null,
    };
  }

  return { status, anuladaEm: null };
}

/** Cobertura com efeito de kit. Esta fronteira é separada do overlay
 *  operacional de propósito: somente a régua de encontros do jovem participante
 *  pode chamar este adaptador; VM de mentor/adulto não recebe estes números. */
export async function getNumerosRematchKitJovem(input: {
  campanhaId: string;
  profileId: string;
  duplaId: string;
}): Promise<number[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campanha_rematch_numeros_kit", {
    p_campanha: input.campanhaId,
    p_profile: input.profileId,
    p_dupla: input.duplaId,
  });
  if (error) throw error;
  return data ?? [];
}

/** Monta a régua de encontros do jovem unindo o overlay operacional da própria
 *  trilha com a cobertura de rematch somente depois que o helper de campanha
 *  autorizou efeito de kit. A separação dos parâmetros impede que cobertura
 *  pós-D0 vire efeito adulto por acidente. */
export function progressoKitCompletoJovemDeCoberturas(input: {
  esperados: number;
  numerosRealizados: readonly number[];
  numerosRegularizadosOperacionais: readonly number[];
  numerosRematchComEfeitoKit: readonly number[];
}): ProgressoKitCompletoJovem {
  return calcularProgressoKitCompletoJovem({
    esperados: input.esperados,
    numerosRealizados: input.numerosRealizados,
    numerosRegularizados: [
      ...input.numerosRegularizadosOperacionais,
      ...input.numerosRematchComEfeitoKit,
    ],
  });
}

/** Fronteira do VM adulto/mentor: o kit depende de estoque congelado, fatos
 *  operacionais atuais e exceção auditada. Não existe parâmetro de cobertura
 *  de rematch aqui — efeito pós-D0 não altera kit adulto por construção. */
export function estadoKitMentorOperacional(
  input: EstadoKitCompletoAdultoInput
) {
  return estadoKitCompletoAdulto(input);
}

/** Prévia operacional de separação da coordenação. Leitura por RPC porque o
 *  cálculo do nível efetivo mora no banco e não pode ser reimplementado no cliente. */
export async function getCampanhaEntregaPrevia(campanhaId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campanha_entrega_previa_separacao", {
    p_campanha: campanhaId,
  });
  if (error) throw error;
  return data ?? [];
}
