"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"
import { useBottomSheetDrag } from "@/lib/sheet-drag"
import { useFecharNoVoltar } from "@/lib/use-fechar-no-voltar"

import { Button } from "@/components/ui/button"
import { X } from "@phosphor-icons/react"

/* Painel lateral (menu do celular): o mesmo Dialog do Base UI — foco preso,
 * Esc fecha, backdrop fecha, scroll da página travado — ancorado numa borda
 * em vez de centralizado. Desliza da borda; o guard global de
 * prefers-reduced-motion zera a animação. */

const SheetContext = React.createContext<{
  aberto: boolean
  fechar: () => void
} | null>(null)

function Sheet({
  open,
  defaultOpen,
  onOpenChange,
  actionsRef,
  voltarFecha = true,
  ...props
}: DialogPrimitive.Root.Props & { voltarFecha?: boolean }) {
  const [aberto, setAberto] = React.useState(defaultOpen ?? false)
  const internas = React.useRef<DialogPrimitive.Root.Actions | null>(null)
  const acoes = actionsRef ?? internas
  const atual = open ?? aberto
  const fechar = () => acoes.current?.close()
  useFecharNoVoltar(voltarFecha && atual, fechar)

  return (
    <SheetContext.Provider value={{ aberto: atual, fechar }}>
      <DialogPrimitive.Root
        data-slot="sheet"
        {...props}
        open={atual}
        actionsRef={acoes}
        onOpenChange={(o, detalhes) => {
          setAberto(o)
          onOpenChange?.(o, detalhes)
        }}
      />
    </SheetContext.Provider>
  )
}

function SheetTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="sheet-close" {...props} />
}

const LADO = {
  left: "inset-y-0 left-0 h-dvh w-[min(20rem,85vw)] border-r data-open:slide-in-from-left data-closed:slide-out-to-left",
  right: "inset-y-0 right-0 h-dvh w-[min(20rem,85vw)] border-l data-open:slide-in-from-right data-closed:slide-out-to-right",
  // painel de rodapé (assistente no mobile): altura alvo do design, arredonda
  // só em cima e desliza da borda inferior — cobre nav+FAB pelo z-50
  bottom: "inset-x-0 bottom-0 h-[min(70dvh,640px)] rounded-t-2xl border-t data-open:slide-in-from-bottom data-closed:slide-out-to-bottom",
} as const

function SheetContent({
  className,
  children,
  side = "left",
  showCloseButton = true,
  closeLabel = "Fechar menu",
  keepMounted,
  arrastavel = true,
  mostrarAlca = true,
  antesDeFechar,
  onArrastoMudar,
  ref,
  ...props
}: DialogPrimitive.Popup.Props & {
  side?: keyof typeof LADO
  showCloseButton?: boolean
  /** Nome acessível do X — "menu" é o caso do kit (nav); sheets de conteúdo
   *  passam "Fechar". */
  closeLabel?: string
  /** Habilita gesto de arrastar/rolar pra baixo pra fechar em side="bottom". */
  arrastavel?: boolean
  /** Exibe a alça visual discreta no topo em side="bottom". */
  mostrarAlca?: boolean
  /** Se retornar false, o swipe-to-close faz spring back em vez de tirar o
   *  sheet da tela e dispara onOpenChange(false) pro host confirmar descarte. */
  antesDeFechar?: () => boolean
  /** Notifica início/fim do arrasto (ex.: congelar recalc de teclado na Liza). */
  onArrastoMudar?: (arrastando: boolean) => void
} & Pick<DialogPrimitive.Portal.Props, "keepMounted">) {
  const ctx = React.useContext(SheetContext)
  const [popupEl, setPopupEl] = React.useState<HTMLDivElement | null>(null)
  const setPopupRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      setPopupEl(node)
      if (typeof ref === "function") ref(node)
      else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node
    },
    [ref]
  )

  const podeArrastar = side === "bottom" && arrastavel
  const { alcaProps } = useBottomSheetDrag({
    popupEl,
    ativo: podeArrastar && (ctx?.aberto ?? true),
    fechar: () => ctx?.fechar(),
    antesDeFechar,
    onArrastoMudar,
  })

  return (
    <DialogPrimitive.Portal keepMounted={keepMounted}>
      {/* sem backdrop-blur: blur animado sobre scrim translúcido pisca
          preto no Chrome Android (camada do filtro compõe antes de
          amostrar o fundo) — e blur-xs num scrim de 20% nem se percebe */}
      <DialogPrimitive.Backdrop
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-[var(--overlay-forte)] duration-200 ease-[cubic-bezier(0.2,0,0,1)] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <DialogPrimitive.Popup
        ref={setPopupRef}
        data-slot="sheet-content"
        className={cn(
          /* will-change aqui é just-in-time de graça: keepMounted deixa o
             popup hidden (sem camada); ao exibir, ele já nasce promovido —
             sem o raster em main-thread + re-promoção no meio do slide */
          "fixed z-50 flex flex-col overflow-y-auto border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[var(--shadow-modal)] outline-none duration-200 ease-[cubic-bezier(0.2,0,0,1)] will-change-transform data-open:animate-in data-closed:animate-out",
          LADO[side],
          className
        )}
        {...props}
      >
        {podeArrastar && mostrarAlca && (
          <div
            data-slot="sheet-handle"
            aria-hidden
            {...alcaProps}
            className="mx-auto grid h-6 w-28 shrink-0 cursor-grab touch-none place-items-center active:cursor-grabbing"
          >
            <span className="h-1 w-9 rounded-full bg-muted-foreground/30" />
          </div>
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "absolute right-2",
                  side === "bottom"
                    ? "top-2"
                    : "top-[max(0.5rem,env(safe-area-inset-top))]"
                )}
              />
            }
          >
            <X />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function SheetTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-base leading-snug font-semibold text-balance", className)}
      {...props}
    />
  )
}

export { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger }
