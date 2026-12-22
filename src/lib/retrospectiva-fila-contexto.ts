// Contexto de autorização da fila de retrospectivas, compartilhado pelas
// server actions (actions-retrospectiva-fila.ts) e pela rota SSE do
// "Regenerar todas" — a MESMA regra fail-closed nos dois caminhos:
// demo recusado, sessão presente, papel primário coordenacao ativo
// (espelho do my_role() da 0003). Nada de lógica frouxa duplicada.

import { demoAtivo } from "./demo/mode";
import { DEMO_MSG } from "./demo/shared";
import { me } from "./sessao-action";
import { ERRO_SOMENTE_COORDENACAO } from "./retrospectiva-lote-fila";

type SessaoMe = Awaited<ReturnType<typeof me>>;

export type ContextoFila =
  | { error: string; status: number }
  | { supabase: SessaoMe["supabase"]; me: NonNullable<SessaoMe["me"]> };

export async function contextoFila(): Promise<ContextoFila> {
  if (await demoAtivo()) return { error: DEMO_MSG, status: 403 };
  const { supabase, me: eu } = await me();
  if (!eu) return { error: "Sessão expirada. Entre de novo.", status: 401 };
  if (eu.role !== "coordenacao" || eu.ativo === false) {
    return { error: ERRO_SOMENTE_COORDENACAO, status: 403 };
  }
  return { supabase, me: eu };
}
