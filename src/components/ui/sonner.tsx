"use client"

import { useEffect, useState } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useDesktop } from "@/lib/use-desktop"
import { CheckCircle, Info, Warning, XCircle, SpinnerGap } from "@phosphor-icons/react"

/** Tema resolvido do <html> (REALIZA-192): o <Sonner> tem theme próprio —
 *  seguir a classe .dark cobre tanto o "escuro" explícito quanto o "auto"
 *  (que o script inline/TemaSync aplicam antes e depois da hidratação). */
function useTemaResolvido(): "light" | "dark" {
  const [escuro, setEscuro] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark")
  )
  useEffect(() => {
    const d = document.documentElement
    const obs = new MutationObserver(() =>
      setEscuro(d.classList.contains("dark"))
    )
    obs.observe(d, { attributes: true, attributeFilter: ["class"] })
    return () => obs.disconnect()
  }, [])
  return escuro ? "dark" : "light"
}

const Toaster = ({ ...props }: ToasterProps) => {
  // no celular o pé da tela é da ação (rodapé de sheet, barra do registro,
  // nav): o aviso entra por cima pra nunca tapar o botão que a pessoa usa
  const desktop = useDesktop()
  return (
    <Sonner
      theme={useTemaResolvido()}
      className="toaster group"
      /* sonner 2.x não tem duração por tipo no toastOptions — 8s global pra dar
         tempo de ler erro com copy longa; um erro específico ainda pode pedir
         mais via toast.error(msg, { duration }) */
      duration={8000}
      icons={{
        success: (
          <CheckCircle className="size-4" />
        ),
        info: (
          <Info className="size-4" />
        ),
        warning: (
          <Warning className="size-4" />
        ),
        error: (
          <XCircle className="size-4" />
        ),
        loading: (
          <SpinnerGap className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          fontFamily: "var(--font-sans)",
          /* richColors (ativado no layout) tingido pelos tokens do tema */
          "--success-bg": "color-mix(in oklab, var(--ok) 12%, var(--popover))",
          "--success-border": "color-mix(in oklab, var(--ok) 35%, var(--border))",
          "--success-text": "var(--ok-text)",
          "--error-bg": "color-mix(in oklab, var(--danger) 8%, var(--popover))",
          "--error-border": "color-mix(in oklab, var(--danger) 30%, var(--border))",
          "--error-text": "var(--danger-text)",
          "--warning-bg": "color-mix(in oklab, var(--warn) 15%, var(--popover))",
          "--warning-border": "color-mix(in oklab, var(--warn) 40%, var(--border))",
          "--warning-text": "var(--warn-text)",
          "--info-bg": "var(--muted)",
          "--info-border": "var(--border)",
          "--info-text": "var(--foreground)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
      position={desktop ? (props.position ?? "bottom-right") : "top-center"}
    />
  )
}

export { Toaster }
