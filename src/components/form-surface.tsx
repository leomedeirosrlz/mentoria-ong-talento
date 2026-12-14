"use client";

// "Superfície única por viewport" (spec 022 — US5/US6): form denso (3+
// campos ou select com 8+ itens) nunca abre no `md` de 448px. No desktop
// vira Dialog `lg`+; no celular vira Sheet de rodapé com a ação presa no
// pé — não some abaixo da dobra nem do teclado virtual. É o mesmo padrão
// que já vivia em combinar-plano.tsx e seletor-dia-hora.tsx, extraído
// quando virou convenção dos forms densos.
//
// O `footer` é renderizado pela superfície, fora do `children` — quando o
// corpo é um <form>, o botão de submit do rodapé se associa pelo atributo
// nativo `form={id}` (o <form> não precisa englobar o chrome inteiro).
// Quem não tem <form> segue com onClick no botão, como antes.

import { useState, type ReactElement, type ReactNode } from "react";
import { useDesktop } from "@/lib/use-desktop";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/** Só `lg` pra cima — `sm`/`md` ficam fora do tipo de propósito: a
 *  superfície existe justamente pros forms densos, e a convenção exige
 *  respiro. Confirmação e campo único seguem no DialogContent puro. */
export type FormSurfaceSize = "lg" | "xl" | "2xl" | "3xl" | "full";

export function FormSurface({
  open,
  onOpenChange,
  trigger,
  titulo,
  descricao,
  size = "lg",
  footer,
  confirmarFechar = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gatilho opcional: o elemento (geralmente um Button) que abre a
   *  superfície. Renderizado no lugar da FormSurface na árvore e recebe
   *  as props de trigger do kit (aria-haspopup, foco devolvido ao
   *  fechar). Quem abre por menu/estado deixa sem. */
  trigger?: ReactElement;
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Largura do Dialog no desktop — `lg` (512px) por padrão. */
  size?: FormSurfaceSize;
  /** Ações do rodapé — sempre fixas no pé da área rolante nos dois
   *  modos. No Sheet já vem com a gramática de botões do DialogFooter
   *  (coluna invertida no estreito, fila à direita no largo). */
  footer?: ReactNode;
  /** Quando true, tentar fechar com rascunho sujo exibe faixa inline de
   *  confirmação antes de descartar (sem window.confirm nem Dialog sobre Dialog). */
  confirmarFechar?: boolean;
  children: ReactNode;
}) {
  const desktop = useDesktop();
  const [pedindoConfirmacao, setPedindoConfirmacao] = useState(false);

  // se o pai fechou programaticamente (ex.: após salvar), limpa o aviso
  const [ultimoOpen, setUltimoOpen] = useState(open);
  if (open !== ultimoOpen) {
    setUltimoOpen(open);
    if (!open && pedindoConfirmacao) setPedindoConfirmacao(false);
  }

  function handleOpenChange(proximo: boolean) {
    if (!proximo && confirmarFechar && !pedindoConfirmacao) {
      setPedindoConfirmacao(true);
      return;
    }
    setPedindoConfirmacao(false);
    onOpenChange(proximo);
  }

  const avisoDescarte = pedindoConfirmacao ? (
    <div
      role="alert"
      data-slot="confirmar-descarte"
      className="flex flex-col gap-2.5 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="min-w-0 font-medium text-[var(--warn-text)] sm:flex-1">
        Você tem dados preenchidos. Deseja fechar e descartar?
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 md:pointer-fine:min-h-9"
          autoFocus
          onClick={() => setPedindoConfirmacao(false)}
        >
          Continuar editando
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="min-h-11 md:pointer-fine:min-h-9"
          onClick={() => {
            setPedindoConfirmacao(false);
            onOpenChange(false);
          }}
        >
          Descartar
        </Button>
      </div>
    </div>
  ) : null;

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        {trigger ? <DialogTrigger render={trigger} /> : null}
        <DialogContent size={size}>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            {descricao ? (
              <DialogDescription>{descricao}</DialogDescription>
            ) : null}
          </DialogHeader>
          {avisoDescarte}
          {children}
          {footer ? <DialogFooter sticky>{footer}</DialogFooter> : null}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {trigger ? <SheetTrigger render={trigger} /> : null}
      <SheetContent
        side="bottom"
        closeLabel="Fechar"
        antesDeFechar={() => !confirmarFechar || pedindoConfirmacao}
        // h-auto: a folha cresce com o form e capa em 90dvh pros densos
        // (com teclado aberto 390x420 aproveita melhor a altura útil);
        // pt-1.5: a alça interativa mora no SheetContent; pb-0: o respiro
        // do pé mora no próprio rodapé sticky, zerando o gap.
        className="h-auto max-h-[90dvh] bg-popover px-4 pt-1.5 pb-0 text-popover-foreground"
      >
        <div className="pr-11">
          <SheetTitle>{titulo}</SheetTitle>
          {descricao ? (
            // DialogDescription é o mesmo primitive (Dialog.Description)
            // — dentro do Sheet liga o aria-describedby do popup igual
            <DialogDescription className="mt-1">
              {descricao}
            </DialogDescription>
          ) : null}
        </div>
        {avisoDescarte ? <div className="mt-3">{avisoDescarte}</div> : null}
        <div className={footer ? "mt-4" : "mt-4 has-[[data-sticky]]:pb-0 pb-4"}>
          {children}
        </div>
        {footer ? (
          // mesma gramática do combinar-plano: faixa colada no pé do
          // scrollport sangrando o p-4 do SheetContent, com respiro pro
          // indicador do iPhone
          <div className="sticky bottom-0 -mx-4 mt-4 flex flex-col-reverse gap-2 border-t border-border/60 bg-popover px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end">
            {footer}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
