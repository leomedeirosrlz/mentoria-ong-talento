import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { demoAtivo } from "./demo/mode";

// Núcleo server-side da autoemissão de documentos (0206), sem o literal
// `import "server-only"` pelo mesmo motivo do plano-servico (527): módulos
// de domínio entram no vitest fora do Next. Não importar de client components.
//
// A ordem não pode depender do layout chamar antes da página: o Next renderiza
// os dois em paralelo e uma query React.cache iniciada pela página seria
// reusada pelo layout mesmo depois da RPC gravar. O guard cacheado por request
// vira dependência de dado das leituras — quem lê pendência espera a mesma
// emissão idempotente terminar, sem repetir a RPC na request.
export const garantirDocumentosDoRequest = cache(async () => {
  if (await demoAtivo()) return { ok: true };
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("garantir_documentos_devidos");
    if (error) {
      console.error("garantirDocumentosDevidos:", error);
      return { error: "Não foi possível garantir os documentos." };
    }
    return { ok: true };
  } catch (e) {
    console.error("garantirDocumentosDevidos:", e);
    return { error: "Não foi possível garantir os documentos." };
  }
});
