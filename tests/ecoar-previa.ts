// A confirmação só roda se a prévia recalculada for igual à gravada. Quem
// testa o que vem depois do "sim" passa por aqui: o consumo do banco falso
// devolve o resumo que a prévia de verdade teria gravado.

import type { SupabaseClient } from "@supabase/supabase-js";
import { montarPrevia, type PreviaBruta } from "@/lib/ia/previa";
import { IA_TOOLS, type IaToolNome } from "@/lib/ia/tools";

export async function ecoarPrevia(
  supabase: SupabaseClient,
  nome: string,
  args: Record<string, unknown>
): Promise<void> {
  const tool = IA_TOOLS[nome as IaToolNome] as unknown as {
    schema: { parse: (a: unknown) => unknown };
    resumo: (a: unknown, s: SupabaseClient) => PreviaBruta | Promise<PreviaBruta>;
  };
  const dominio = { ...args };
  delete dominio.confirmacao_id;
  const { resumo } = montarPrevia(
    await tool.resumo(tool.schema.parse(dominio), supabase)
  );
  const alvo = supabase as unknown as {
    rpc: (nome: string, params?: unknown) => unknown;
  };
  const original = alvo.rpc.bind(alvo);
  alvo.rpc = (rpc, params) => {
    const resposta = original(rpc, params);
    return rpc === "ia_confirmacao_consumir"
      ? Promise.resolve({ data: resumo, error: null })
      : resposta;
  };
}
