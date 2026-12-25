"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"
import { useFecharNoVoltar } from "@/lib/use-fechar-no-voltar"

import { Button } from "@/components/ui/button"
import { X } from "@phosphor-icons/react"

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  actionsRef,
  ...props
}: DialogPrimitive.Root.Props) {
  const [aberto, setAberto] = React.useState(defaultOpen ?? false)
  const internas = React.useRef<DialogPrimitive.Root.Actions | null>(null)
  const acoes = actionsRef ?? internas
  const atual = open ?? aberto
  // gesto/botão de voltar fecha o dialog aberto em vez de sair da rota
  useFecharNoVoltar(atual, () => acoes.current?.close())

  return (
    <DialogPrimitive.Root
      data-slot="dialog"
      {...props}
      open={atual}
      actionsRef={acoes}
      onOpenChange={(o, detalhes) => {
        setAberto(o)
        onOpenChange?.(o, detalhes)
      }}
    />
  )
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    // mesmo véu do Sheet, sem backdrop-blur: confirmação e formulário são a
    // mesma camada, e o blur animado pisca preto no Chrome Android
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-[var(--overlay-forte)] duration-150 ease-[cubic-bezier(0.2,0,0,1)] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

/** Larguras do popup a partir de `sm:` — em mobile todo dialog já fica
 *  limitado por `max-w-[calc(100%-2rem)]`. O default subiu de `sm`
 *  (384px, muito apertado pra forms no desktop) pra `md` (448px).
 *  `size` entra ANTES do `className` no cn(): como `cn` é
 *  tailwind-merge, um `sm:max-w-*` passado no call site sempre vence. */
const DIALOG_SIZES = {
  /** Confirmações/aviso com 1–2 linhas — o 384px antigo. */
  sm: "sm:max-w-sm",
  /** Default. Forms curtos (1–2 campos). */
  md: "sm:max-w-md",
  /** Forms com alguns campos empilhados. */
  lg: "sm:max-w-lg",
  /** Forms com textarea, grade de campos ou selects lado a lado. */
  xl: "sm:max-w-xl",
  /** Conteúdo largo: listas roláveis, grids, preview. */
  "2xl": "sm:max-w-2xl",
  /** Tabelas/builders/importação — quase viewport. */
  "3xl": "sm:max-w-3xl",
  /** Largura total disponível (viewport - 2rem). */
  full: "sm:max-w-[calc(100%-2rem)]",
} as const

type DialogSize = keyof typeof DIALOG_SIZES

function DialogContent({
  className,
  children,
  showCloseButton = true,
  size = "md",
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  /** Largura máxima no desktop. Default `md` (448px). */
  size?: DialogSize
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full min-w-0 max-w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-x-clip overflow-y-auto rounded-xl bg-popover p-4 has-[[data-slot=dialog-footer][data-sticky]]:pb-0 has-[[data-sticky]]:pb-0 text-sm text-popover-foreground shadow-[var(--shadow-modal)] duration-150 ease-[cubic-bezier(0.2,0,0,1)] outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-open:slide-in-from-bottom-2 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-closed:slide-out-to-bottom-2 [&>*]:min-w-0",
          DIALOG_SIZES[size],
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <X
            />
            <span className="sr-only">Fechar</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      // pr-11: o X absoluto (size-11 = 44px em right-2) ocupa 36px dentro
      // do content box no toque (celular e tablet) — só reduz em pointer:fine
      className={cn("flex min-w-0 flex-col gap-2 pr-11 md:pointer-fine:pr-8", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  sticky = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
  /** Fixa o footer no pé da área rolante do popup — forms altos onde a
   *  ação principal sumiria abaixo da dobra. O `-mb-4` do chrome faz o
   *  padding inferior sangrar pra fora do scrollport quando preso, então
   *  os botões ficam rentes à borda sem gap visível. */
  sticky?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      data-sticky={sticky ? "" : undefined}
      className={cn(
        "-mx-4 flex flex-col-reverse gap-2 rounded-b-xl border-t border-border/60 bg-popover px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-5 sm:py-3.5",
        sticky ? "sticky bottom-0 z-10" : "-mb-4",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Fechar
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "text-base leading-snug font-semibold text-balance",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
