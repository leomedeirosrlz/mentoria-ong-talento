import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/* Hierarquia de ação, em ordem de ênfase — uma decisiva por contexto:
 *   default (1 ação decisiva por contexto) > outline (suporte) >
 *   ghost (baixa ênfase) > destructive (raro, com confirmação) >
 *   link (navegação inline). "secondary" saiu do vocabulário.
 *
 * Relevo é o sinal de "dá para tocar": default, outline e destructive têm
 * aresta embaixo e afundam ao toque; desativado perde o relevo inteiro, em vez
 * de só desbotar. As camadas moram nos tokens --tecla-* (globals.css). */

// quem abre menu ou janela não afunda: o gatilho fica preso no lugar enquanto
// o painel ancora nele. Transição explícita: transition-all animaria layout
const AFUNDA = "active:not-aria-[haspopup]:translate-y-[2px]"
const SEM_RELEVO =
  "disabled:bg-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none aria-disabled:bg-none aria-disabled:bg-muted aria-disabled:text-muted-foreground aria-disabled:shadow-none"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[0.875rem] text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow,translate,scale] duration-100 ease-snappy outline-none select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-invalid:outline-2 aria-invalid:outline-offset-3 aria-invalid:outline-destructive md:pointer-fine:rounded-[0.625rem] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: `bg-primary text-primary-foreground bg-(image:--tecla-lima-fundo) font-semibold shadow-[var(--tecla-lima)] hover:brightness-[1.03] active:not-aria-[haspopup]:shadow-[var(--tecla-lima-apertada)] ${AFUNDA} ${SEM_RELEVO}`,
        outline: `bg-(--tecla-fundo) text-foreground shadow-[var(--tecla)] hover:shadow-[var(--tecla-hover)] active:not-aria-[haspopup]:shadow-[var(--tecla-apertada)] aria-expanded:bg-accent aria-expanded:shadow-[var(--tecla-apertada)] ${AFUNDA} ${SEM_RELEVO}`,
        ghost:
          "text-foreground hover:bg-foreground/[0.07] active:not-aria-[haspopup]:scale-[0.97] active:bg-foreground/[0.11] aria-expanded:bg-foreground/[0.09] disabled:opacity-45 aria-disabled:opacity-45",
        destructive: `bg-(--tecla-fundo) text-[var(--danger-text)] shadow-[var(--tecla-perigo)] hover:bg-[var(--danger-bg)] focus-visible:outline-destructive active:not-aria-[haspopup]:shadow-[var(--tecla-apertada)] ${AFUNDA} ${SEM_RELEVO}`,
        // lima é preenchimento, nunca texto (contraste): no link ele vira o
        // sublinhado, que é o que diz "isto leva a algum lugar"
        link: "font-semibold text-foreground underline decoration-foreground/35 decoration-1 underline-offset-[5px] hover:decoration-foreground disabled:opacity-45",
      },
      size: {
        default:
          "h-11 gap-2 px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5 md:pointer-fine:h-9 md:pointer-fine:px-3.5 md:pointer-fine:has-data-[icon=inline-end]:pr-3 md:pointer-fine:has-data-[icon=inline-start]:pl-3",
        xs: "h-11 gap-1 px-3 text-xs md:pointer-fine:h-7 md:pointer-fine:rounded-lg md:pointer-fine:px-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-11 gap-1.5 px-3.5 text-[0.8125rem] md:pointer-fine:h-8 md:pointer-fine:rounded-[0.5625rem] md:pointer-fine:px-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4 md:pointer-fine:h-10 md:pointer-fine:px-4 md:pointer-fine:rounded-[0.6875rem]",
        icon: "size-11 md:pointer-fine:size-9",
        "icon-xs":
          "size-11 md:pointer-fine:size-7 md:pointer-fine:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-11 md:pointer-fine:size-8 md:pointer-fine:rounded-[0.5625rem]",
        "icon-lg": "size-12 md:pointer-fine:size-10 md:pointer-fine:rounded-[0.6875rem]",
      },
    },
    compoundVariants: [
      // link não é tecla: sem a altura e o recuo de botão no desktop
      { variant: "link", size: "default", class: "px-0.5" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
