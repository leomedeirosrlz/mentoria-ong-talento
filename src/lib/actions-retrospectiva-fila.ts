"use server";

// Actions da fila rápida de revisão da retrospectiva agregada (F15/C3).
// Toda decisão de permissão e transição de estado fica nas RPCs definer
// da 0255 — a action só valida formato, converte erro e revalida a fila,
// mesmo contrato das actions da campanha. Não existe caminho de UI para
// escrita direta nas tabelas da retrospectiva.

import { revalidatePath } from "next/cache";
import { demoAtivo } from "./demo/mode";
import { DEMO_MSG } from "./demo/shared";
import { me } from "./sessao-action";
import { erroAmigavel } from "./utils";
import {
  MOTIVO_REGENERACAO,
  omitirConectorNaMontagem,
  registrarGeracaoBatch,
  type MontagemPersistida,
} from "./retrospectiva-geracoes";
import { DEPS_REAIS_LOTE } from "./jobs-retrospectiva";
import { avisarRetrospectivaPublicada } from "./retrospectiva-aviso-email";
import {
  codificarCursor,
  ERRO_CURSOR_INVALIDO,
  ERRO_SOMENTE_COORDENACAO,
  executarDisparoFila,
  lerCursor,
} from "./retrospectiva-lote-fila";

function erroRpc(error: { message: string; code?: string }): string {
  // P0001 = raise exception do plpgsql — a mensagem pt-BR da RPC é a que
  // a pessoa revisora precisa ler
  if (error.code === "P0001" && error.message) return error.message;
  return erroAmigavel(error);
}

async function contexto() {
  if (await demoAtivo()) return { error: DEMO_MSG } as const;
  const { supabase, me: eu } = await me();
  if (!eu) return { error: "Sessão expirada. Entre de novo." } as const;
  // Fail-closed no servidor, além das RPCs: só o papel primário
  // coordenacao (espelho do my_role() da 0003, ativo incluso) opera a fila.
  if (eu.role !== "coordenacao" || eu.ativo === false) {
    return { error: ERRO_SOMENTE_COORDENACAO } as const;
  }
  return { supabase, eu } as const;
}

// Publicar ou despublicar muda também o que o jovem e o mentor leem:
// as páginas de leitura saem do cache do servidor junto com a fila.
function revalidarFila() {
  revalidatePath("/retrospectivas");
  revalidatePath("/minha-retrospectiva");
  revalidatePath("/jovem/materiais");
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function transicionar(
  id: string,
  acao: "aprovar" | "publicar" | "rejeitar",
  motivo?: string,
) {
  if (!UUID_RE.test(id)) return { error: "Edição inválida." } as const;
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error } as const;
  const { error } = await ctx.supabase.rpc("retrospectiva_geracao_transicao", {
    p_id: id,
    p_acao: acao,
    ...(motivo != null ? { p_motivo: motivo } : {}),
  });
  if (error) return { error: erroRpc(error) } as const;
  if (acao === "publicar") {
    // depois da RPC, nunca antes: só a publicação que o banco aceitou
    // vira convite. A falha do e-mail não desfaz a publicação.
    const aviso = await avisarRetrospectivaPublicada(ctx.supabase, id, {
      autorId: ctx.eu.id,
    });
    if (aviso.status === "falhou") {
      console.error("publicarRetrospectiva: e-mail não saiu:", aviso.motivo);
    }
  }
  revalidarFila();
  return { ok: true } as const;
}

/** Aprovar: rascunho → revisada. Tecla A na fila. */
export async function aprovarRetrospectiva(id: string) {
  return transicionar(id, "aprovar");
}

/** Publicar: revisada → publicada. Só depois da aprovação — o leitor passa
 *  a ver esta versão na superfície dele e, na primeira publicada da
 *  edição, recebe o e-mail de retrospectiva pronta. Tecla P na fila. */
export async function publicarRetrospectiva(id: string) {
  return transicionar(id, "publicar");
}

/** Rejeitar com motivo obrigatório: a próxima montagem vira versão n+1.
 *  Tecla R na fila (abre o campo de motivo). */
export async function rejeitarRetrospectiva(id: string, motivo: string) {
  const limpo = motivo.trim();
  if (limpo.length < 3 || limpo.length > 500) {
    return { error: "Informe um motivo entre 3 e 500 caracteres." } as const;
  }
  return transicionar(id, "rejeitar", limpo);
}

/** Regenerar: no mundo da biblioteca não há geração por pessoa para
 *  re-rodar — regenerar é rejeitar com o motivo padronizado, e a próxima
 *  montagem do batch recria a edição como versão nova. Tecla G na fila. */
export async function regenerarRetrospectiva(id: string) {
  return transicionar(id, "rejeitar", MOTIVO_REGENERACAO);
}

/** Liga/desliga o e-mail "Sua retrospectiva está pronta" na fila.
 *  A row singleton (id=true) da 0259 é upsertada pela policy de coordenação;
 *  ausência da row continua equivalendo a ligado. */
export async function definirEnvioEmailRetrospectiva(
  ligado: boolean,
): Promise<{ ok: true; ligado: boolean } | { error: string }> {
  if (typeof ligado !== "boolean") {
    return { error: "Informe ligado ou desligado." } as const;
  }
  const ctx = await contexto();
  if ("error" in ctx) {
    return { error: ctx.error ?? "Não foi possível alterar a configuração." };
  }

  const { error } = await ctx.supabase.from("retrospectiva_email_config").upsert(
    {
      id: true,
      enviar_emails: ligado,
      atualizado_por: ctx.eu.id,
      atualizado_em: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) {
    console.error("definirEnvioEmailRetrospectiva:", error.message);
    return { error: "Não consegui salvar a configuração de e-mail. Tente de novo." } as const;
  }
  revalidatePath("/retrospectivas");
  return { ok: true as const, ligado };
}

/** Omitir conector (tecla O): o texto da junção vira o neutro da
 *  biblioteca — nunca buraco na frase. A cirurgia no jsonb é código puro
 *  aqui no servidor; a RPC trava o estado rascunho e audita no ledger. */
export async function omitirConectorRetrospectiva(
  id: string,
  chaveConector: string,
) {
  if (!UUID_RE.test(id)) return { error: "Edição inválida." } as const;
  if (!/^conector:\d+:(abertura|transicao_blocos|corpo|fecho)$/.test(chaveConector)) {
    return { error: "Conector inválido." } as const;
  }
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error } as const;

  // lê a montagem pela view da coordenação — a RLS já trava o papel
  const { data: geracao, error: erroLeitura } = await ctx.supabase
    .from("retrospectiva_versoes_coordenacao")
    .select("montagem_cenas, estado")
    .eq("id", id)
    .maybeSingle();
  if (erroLeitura) return { error: erroRpc(erroLeitura) } as const;
  if (!geracao) return { error: "Edição não encontrada." } as const;
  if (geracao.estado !== "rascunho") {
    return { error: "Só se omite conector de uma edição em rascunho." } as const;
  }

  const montagem = omitirConectorNaMontagem(
    geracao.montagem_cenas as unknown as MontagemPersistida,
    chaveConector,
  );
  if (!montagem) {
    return { error: "Conector não encontrado nesta edição." } as const;
  }

  const { error } = await ctx.supabase.rpc(
    "retrospectiva_geracao_atualizar_montagem",
    {
      p_id: id,
      p_montagem: JSON.parse(JSON.stringify(montagem)),
      p_conector_omitido: chaveConector,
    },
  );
  if (error) return { error: erroRpc(error) } as const;
  revalidarFila();
  return { ok: true } as const;
}

/** Um chunk do lote F16 disparado pela coordenação, na MESMA lib do job:
 *  a sessão dela só autoriza e audita — quem lê cada retrospectiva é a
 *  sessão efêmera do próprio leitor, dentro do runner. O cursor volta
 *  opaco assinado (nunca o id cru para o browser) e só a resposta o
 *  carrega; persistir exige confirmação explícita + flag de janela. */
export async function rodarChunkLoteRetrospectiva(entrada: {
  modo: "dry-run" | "persistir";
  confirmado?: boolean;
  /** "Regenerar todas": versão nova para toda edição do trecho, mesmo com
   *  os mesmos fatos. Só vale para persistir, com a mesma confirmação. */
  forcar?: boolean;
  cursorToken?: string | null;
  limite?: number;
}) {
  if (entrada.modo !== "dry-run" && entrada.modo !== "persistir") {
    return { error: "Modo inválido." } as const;
  }
  const cursor = lerCursor(entrada.cursorToken);
  if (!cursor.ok) return { error: ERRO_CURSOR_INVALIDO } as const;
  const ctx = await contexto();
  if ("error" in ctx) return { error: ctx.error } as const;

  const disparo = await executarDisparoFila(
    {
      modo: entrada.modo,
      confirmado: entrada.confirmado === true,
      cursor: cursor.cursor,
      limite: entrada.limite,
    },
    ctx.eu,
    {
      ...DEPS_REAIS_LOTE,
      registrar: registrarGeracaoBatch({
        forcar: entrada.modo === "persistir" && entrada.forcar === true,
      }),
    },
  );
  if (!disparo.ok) return { error: disparo.error } as const;

  const { resultado } = disparo;
  if (entrada.modo === "persistir") revalidarFila();
  return {
    ok: true as const,
    resultado: {
      modo: resultado.modo,
      contadores: resultado.contadores,
      cursorToken:
        resultado.proximoCursor != null
          ? codificarCursor(resultado.proximoCursor)
          : null,
    },
  };
}
