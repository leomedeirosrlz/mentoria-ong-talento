"use client";

import { ChatText } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { pedirALiza } from "@/lib/liza-pedido";

// CTA dos templates de mensagem (REALIZA-388): o documento segue verbatim
// — quem personaliza é a Liza. O clique dispara o evento que a bolha
// escuta (abre o painel + envia a pergunta com o slug); o rascunho
// personalizado sai no bloco editável da conversa.
export function PedirLizaPersonalizar({ pergunta }: { pergunta: string }) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between sm:rounded-xl sm:border sm:border-border/60 sm:border-l-4 sm:border-l-[var(--brand-lime)] sm:bg-muted/40 sm:px-4 sm:py-3.5 print:hidden">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          Quer a mensagem pronta, com os nomes de verdade?
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          A Liza preenche o modelo com os dados da dupla e entrega o texto
          pronto pra editar, copiar ou abrir no WhatsApp.
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        className="w-full shrink-0 sm:w-auto"
        onClick={() => pedirALiza(pergunta)}
      >
        <ChatText size={15} aria-hidden />
        Pedir pra Liza personalizar
      </Button>
    </div>
  );
}
