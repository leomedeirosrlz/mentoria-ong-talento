import { enviarEmailsLote } from "./email";
import type { createClient } from "./supabase/server";

/** A action já autorizou o chamado. Usa a sessão dela no log e aguarda
 *  o envio antes de revalidar; falha do e-mail não desfaz a gravação. */
export async function enviarEmailChamado(
  supabase: Awaited<ReturnType<typeof createClient>>,
  envio: {
    chamadoId: string | undefined;
    para: string[];
    assunto: string;
    html: string;
    contexto: string;
  }
) {
  try {
    const r = await enviarEmailsLote({
      para: envio.para,
      assunto: envio.assunto,
      html: envio.html,
    });
    const { error } = await supabase.rpc("registrar_email_chamado", {
      p_chamado_id: envio.chamadoId,
      p_assunto: envio.assunto,
      p_destinatarios: envio.para.length,
      p_enviados: r.enviados,
      p_falhas: r.falhas,
    });
    if (error) console.error(`${envio.contexto}: log email`, error);
  } catch (e) {
    console.error(`${envio.contexto}: email`, e);
  }
}
