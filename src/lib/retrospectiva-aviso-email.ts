// E-mail "sua retrospectiva está pronta" (pedido do Thiago, 16/12): sai na
// publicação individual, depois da revisão manual da coordenação, e só na
// PRIMEIRA publicada de cada edição. Correção publicada depois (versão
// n+1 da mesma edição) não avisa de novo: a pessoa já foi convidada e a
// leitura sempre pega a publicada mais alta.
//
// Onde isto NÃO roda, por construção: o batch e o dry-run só registram
// rascunhos (nenhum deles publica), e o envio em si passa por
// enviarEmailsLote, que sem RESEND_API_KEY não tenta nada. Nada aqui
// lança: o e-mail é complemento da publicação, que já aconteceu.
//
// Dedupe: a RPC de transição trava a linha (for update) e só publica uma
// revisada, então a mesma versão nunca publica duas vezes; entre versões,
// a contagem de publicadas da edição decide. Depois da 0260 o envio aceito
// também deixa uma row em emails_enviados (tipo 'retrospectiva', ref_id =
// id da geração) e essa row é consultada antes de mandar: repetição para a
// mesma geração vira ja_avisado em vez de e-mail duplicado. A row só grava
// depois do provedor aceitar; falha de log não desfaz a publicação nem
// dispara reenvio automático.

import { enviarEmailsLote, SITE_URL, type EnvioLoteResult } from "./email";
import { emailRetrospectivaPronta } from "./email-templates";
import { lerConfigEmailRetrospectiva } from "./retrospectiva-email-config";
import type { createClient } from "./supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type EstadoLogAviso =
  | { ok: true }
  | { ok: false; motivo: string };

export type AvisoRetrospectiva =
  | { status: "enviado"; log: EstadoLogAviso }
  | { status: "ja_avisado" }
  | { status: "sem_email" }
  | { status: "inativo" }
  | { status: "desligado" }
  | { status: "falhou"; motivo: string };

export type OpcoesAvisoRetrospectiva = {
  enviar?: (args: {
    para: string[];
    assunto: string;
    html: string;
  }) => Promise<EnvioLoteResult>;
  /** Quem publicou (coordenacao) — vai em autor_id no log. */
  autorId?: string | null;
};

export const ASSUNTO_RETROSPECTIVA_PRONTA = "Sua retrospectiva está pronta";

/** Onde cada papel lê a edição agregada publicada. */
export function linkRetrospectiva(papel: "jovem" | "mentor"): string {
  return papel === "jovem"
    ? `${SITE_URL}/jovem/materiais?retrospectiva=stories&edicao=agregada`
    : `${SITE_URL}/minha-retrospectiva`;
}

export function primeiroNomeDe(perfil: {
  nome?: string | null;
  nome_social?: string | null;
}): string {
  const base = (perfil.nome_social || perfil.nome || "").trim();
  return base.split(/\s+/)[0] ?? "";
}

export type EntradaPlanoAviso = {
  geracaoId: string;
  papel: string;
  /** ids das versões publicadas da mesma (leitor, papel, edição),
   *  incluindo a que acabou de publicar. */
  publicadasDaEdicao: string[];
  perfil: { nome?: string | null; nome_social?: string | null; ativo?: boolean | null } | null;
  email: string | null;
};

export type PlanoAviso =
  | { enviar: false; aviso: AvisoRetrospectiva }
  | { enviar: true; para: string; assunto: string; html: string };

/** Decisão pura: avisa só a primeira publicada da edição, de pessoa ativa
 *  e com e-mail. Testável sem banco. */
export function planejarAvisoRetrospectiva(e: EntradaPlanoAviso): PlanoAviso {
  if (e.papel !== "jovem" && e.papel !== "mentor") {
    return { enviar: false, aviso: { status: "falhou", motivo: "papel desconhecido" } };
  }
  const outras = e.publicadasDaEdicao.filter((id) => id !== e.geracaoId);
  if (outras.length > 0) return { enviar: false, aviso: { status: "ja_avisado" } };
  if (!e.perfil || e.perfil.ativo === false) {
    return { enviar: false, aviso: { status: "inativo" } };
  }
  const email = e.email?.trim();
  if (!email) return { enviar: false, aviso: { status: "sem_email" } };
  return {
    enviar: true,
    para: email,
    assunto: ASSUNTO_RETROSPECTIVA_PRONTA,
    html: emailRetrospectivaPronta({
      primeiroNome: primeiroNomeDe(e.perfil),
      papel: e.papel,
      href: linkRetrospectiva(e.papel),
    }),
  };
}

/** Lê o que a decisão precisa com o client da coordenação (as views já
 *  travam o papel no banco) e envia. Chamada só depois que a RPC de
 *  publicação respondeu sem erro. */
export async function avisarRetrospectivaPublicada(
  supabase: Supabase,
  geracaoId: string,
  opcoes: OpcoesAvisoRetrospectiva = {},
): Promise<AvisoRetrospectiva> {
  const enviar = opcoes.enviar ?? enviarEmailsLote;
  const autorId = opcoes.autorId ?? null;
  try {
    // Chave desligada não busca perfil nem histórico e nunca chama o provedor.
    // Erro de leitura da config também não envia (fail-safe); a publicação já
    // aconteceu e não é desfeita por causa do e-mail.
    const config = await lerConfigEmailRetrospectiva(supabase);
    if (!config.ok) {
      return { status: "falhou", motivo: "configuração de e-mail indisponível" };
    }
    if (!config.enviarEmails) return { status: "desligado" };

    const { data: geracao, error: errGeracao } = await supabase
      .from("retrospectiva_versoes_coordenacao")
      .select("id, leitor_profile_id, papel_leitura, edicao_key, estado")
      .eq("id", geracaoId)
      .maybeSingle();
    if (errGeracao || !geracao?.leitor_profile_id || !geracao.edicao_key) {
      return { status: "falhou", motivo: "edição não encontrada" };
    }
    if (geracao.estado !== "publicada") {
      return { status: "falhou", motivo: "edição não está publicada" };
    }
    const leitor = geracao.leitor_profile_id;

    const [publicadas, perfil, contato] = await Promise.all([
      supabase
        .from("retrospectiva_versoes_coordenacao")
        .select("id")
        .eq("leitor_profile_id", leitor)
        .eq("papel_leitura", geracao.papel_leitura ?? "")
        .eq("edicao_key", geracao.edicao_key)
        .eq("estado", "publicada"),
      supabase
        .from("profiles")
        .select("nome, nome_social, ativo")
        .eq("id", leitor)
        .maybeSingle(),
      supabase.from("profiles_contato").select("email").eq("id", leitor).maybeSingle(),
    ]);
    if (publicadas.error) {
      // sem saber se já houve publicada, não arrisca e-mail repetido
      return { status: "falhou", motivo: "histórico de publicações indisponível" };
    }

    const plano = planejarAvisoRetrospectiva({
      geracaoId,
      papel: geracao.papel_leitura ?? "",
      publicadasDaEdicao: (publicadas.data ?? []).flatMap((r) => (r.id ? [r.id] : [])),
      perfil: perfil.data ?? null,
      email: contato.data?.email ?? null,
    });
    if (!plano.enviar) return plano.aviso;

    // Depois da 0260 o log é a trava contra repetição da mesma geração.
    // Erro ao consultar o log também é fail-safe: sem saber se já saiu,
    // não arrisca e-mail repetido.
    const { data: jaLogado, error: errJaLogado } = await supabase
      .from("emails_enviados")
      .select("id")
      .eq("tipo", "retrospectiva")
      .eq("ref_id", geracaoId)
      .gt("enviados", 0)
      .limit(1)
      .maybeSingle();
    if (errJaLogado) {
      return { status: "falhou", motivo: "histórico de envios indisponível" };
    }
    if (jaLogado) return { status: "ja_avisado" };

    const envio = await enviar({ para: [plano.para], assunto: plano.assunto, html: plano.html });
    if (envio.error) return { status: "falhou", motivo: envio.error };
    if (envio.enviados < 1) return { status: "falhou", motivo: "o provedor recusou o envio" };

    // Só depois do provedor aceitar. Uma row por aviso, sem e-mail em claro:
    // audiencia é o papel, falhas fica vazio porque o único destinatário saiu.
    try {
      const { error: errLog } = await supabase.from("emails_enviados").insert({
        autor_id: autorId,
        tipo: "retrospectiva",
        ref_id: geracaoId,
        assunto: plano.assunto,
        audiencia: [geracao.papel_leitura === "jovem" ? "mentorado" : "mentor"],
        destinatarios: 1,
        enviados: envio.enviados,
        falhas: [],
      });
      if (errLog) {
        const motivo = errLog.message || "falha ao gravar o log do e-mail";
        console.error("avisarRetrospectivaPublicada: log", motivo);
        return { status: "enviado", log: { ok: false, motivo } };
      }
      return { status: "enviado", log: { ok: true } };
    } catch (e) {
      const motivo = e instanceof Error ? e.message : "falha ao gravar o log do e-mail";
      console.error("avisarRetrospectivaPublicada: log", motivo);
      return { status: "enviado", log: { ok: false, motivo } };
    }
  } catch (e) {
    console.error("avisarRetrospectivaPublicada:", e);
    return { status: "falhou", motivo: "erro inesperado" };
  }
}
