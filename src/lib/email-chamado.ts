import { enviarEmailsLote, type EnvioLoteResult } from "./email";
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const r = await Promise.race([
      enviarEmailsLote({ para: envio.para, assunto: envio.assunto, html: envio.html }),
      new Promise<EnvioLoteResult>((resolve) => {
        timer = setTimeout(() => resolve({
          enviados: 0, falhas: envio.para, error: "timeout",
        }), 5_000);
      }),
    ]);
    if (r.error === "timeout") console.error(`${envio.contexto}: timeout no envio de e-mail`);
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
  } finally {
    clearTimeout(timer);
  }
}
