import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        // box-shadow na lista suaviza a entrada do focus ring — 150ms ease-snappy;
        // compactação em md+ só vale pra pointer:fine (tablets touch mantêm 44px/16px)
        "h-11 w-full min-w-0 rounded-[0.875rem] border border-input bg-card px-3.5 py-1 text-base shadow-[var(--shadow-inset)] transition-[color,background-color,border-color,box-shadow] duration-150 ease-snappy outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:pointer-fine:h-9 md:pointer-fine:rounded-[0.625rem] md:pointer-fine:px-3 md:pointer-fine:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
