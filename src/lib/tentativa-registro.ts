// Telemetria do form de registro (REALIZA-217, fase 1 — medir antes de
// redesenhar). Uma sessão por abertura do RegistroForm: inicia no mount,
// bate a cada troca de etapa e a cada ~15s com atividade, conclui no
// submit bem-sucedido.
//
// FIRE-AND-FORGET ABSOLUTO: telemetria nunca bloqueia, atrasa ou falha o
// form. RPC do PostgREST é lazy — só `.then()` envia de verdade — e todo
// caminho de erro (rede, permissão, stub da demo) é engolido aqui, no
// wrapper, pra não espalhar `if demo`/try-catch pelo componente.

import type { SupabaseClient } from "@supabase/supabase-js";
import { demoAtivoClient } from "@/lib/demo/shared";
import { dispositivoAtual, type ClasseDispositivo } from "@/lib/dispositivo";

/** Superfície em que o form abriu — casa com o CHECK do banco. */
export type OrigemTentativa = "novo" | "retroativo" | "edicao";
/** Heurística do client — casa com o CHECK do banco. Vive em
 *  lib/dispositivo (o beacon de adoção classifica a mesma coisa); o
 *  alias e o re-export mantêm o nome histórico deste módulo. */
export type DispositivoTentativa = ClasseDispositivo;
export { dispositivoDe, dispositivoAtual } from "@/lib/dispositivo";

/** Abertura do form → uma tentativa. Devolve o id (uuid) ou null — null
 *  é "telemetria desligada" (demo, sem papel, dupla fora do escopo): as
 *  demais funções recebem o id e simplesmente não disparam. */
export async function iniciarTentativa(
  duplaId: string,
  encontroId: string,
  origem: OrigemTentativa
): Promise<string | null> {
  if (demoAtivoClient()) return null;
  try {
    const { createClient } = await import("@/lib/supabase/client");
    const { data } = await createClient().rpc("iniciar_tentativa_registro", {
      p_dupla: duplaId,
      p_encontro: encontroId,
      p_origem: origem,
      p_dispositivo: dispositivoAtual(),
    });
    return typeof data === "string" ? data : null;
  } catch {
    return null;
  }
}

/** Envio sem resposta: o cliente desce sob demanda e todo erro some. */
async function comCliente(
  chamar: (c: SupabaseClient) => PromiseLike<unknown>
) {
  try {
    const { createClient } = await import("@/lib/supabase/client");
    await chamar(createClient());
  } catch {
    // silêncio — a métrica é secundária
  }
}

/** Heartbeat — carimba `ultima_atividade` e o tempo por etapa
 *  (`{ "1": ms, "2": ms, "3": ms }`). Sem id (iniciar não resolveu ou
 *  recusou) é no-op; erro some. */
export function atualizarTentativa(
  id: string | null,
  etapas: Record<string, number>
) {
  if (!id || demoAtivoClient()) return;
  void comCliente((c) =>
    c.rpc("atualizar_tentativa_registro", { p_id: id, p_etapas: etapas })
  );
}

/** Submit bem-sucedido → tentativa concluída com a duração medida no
 *  cliente (abertura → gesto de salvar; o round-trip do server não conta
 *  como preenchimento). `registroId` amarra a sessão ao resultado quando
 *  disponível. */
export function concluirTentativa(
  id: string | null,
  registroId: string | null,
  duracaoMs: number
) {
  if (!id || demoAtivoClient()) return;
  void comCliente((c) =>
    c.rpc("concluir_tentativa_registro", {
      p_id: id,
      p_registro: registroId,
      p_duracao_ms: Math.max(0, Math.round(duracaoMs)),
    })
  );
}
