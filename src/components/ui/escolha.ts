import { cn } from "@/lib/utils";

/** Escolher uma opção entre poucas (resposta de formulário, horário,
 *  prioridade). Solta, é uma tecla em relevo; escolhida, fica tinta e
 *  afundada. Lima não entra aqui: ela é da ação que fecha a tela.
 *
 *  Três formas de saber se está marcada, a mesma aparência:
 *  - `escolha(ativo)` para botão ou link com estado no React;
 *  - `ESCOLHA_ROTULO` para label com o input dentro;
 *  - `ESCOLHA_IRMA` para span logo depois de um input `peer`. */
const FORMA =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[0.875rem] px-3.5 py-2 text-center text-sm leading-tight font-medium transition-[color,background-color,box-shadow,translate] duration-100 ease-snappy select-none md:pointer-fine:min-h-9 md:pointer-fine:rounded-[0.625rem] md:pointer-fine:py-1.5";
const SOLTA = "bg-(--tecla-fundo) text-foreground shadow-[var(--tecla)] active:translate-y-[2px]";

export const escolha = (ativo: boolean) =>
  cn(
    FORMA,
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring",
    ativo
      ? "bg-foreground text-background shadow-[var(--tecla-tinta)] hover:bg-foreground hover:text-background"
      : `${SOLTA} hover:shadow-[var(--tecla-hover)] active:shadow-[var(--tecla-apertada)]`
  );

export const ESCOLHA_ROTULO = `${FORMA} ${SOLTA} not-has-checked:hover:shadow-[var(--tecla-hover)] has-checked:bg-foreground has-checked:text-background has-checked:shadow-[var(--tecla-tinta)] has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-50`;

export const ESCOLHA_IRMA = `${FORMA} ${SOLTA} hover:shadow-[var(--tecla-hover)] peer-checked:bg-foreground peer-checked:text-background peer-checked:shadow-[var(--tecla-tinta)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50`;
