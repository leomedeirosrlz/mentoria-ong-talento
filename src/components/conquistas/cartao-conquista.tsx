"use client";

import { CaretRight } from "@phosphor-icons/react";
import { ConquistaEmblema } from "@/components/conquista-emblema";
import { cn } from "@/lib/utils";
import type { Festa } from "./novas";

/** "Conquista nova", esperando o toque. A peça fica escondida: o presente
 *  se abre na comemoração. */
export function CartaoConquista({
  festa,
  quantas,
  abrir,
  compacto = false,
  className,
}: {
  festa: Festa;
  quantas: number;
  abrir: () => void;
  /** botão de uma linha, para caber em um espaço já reservado na página */
  compacto?: boolean;
  className?: string;
}) {
  const titulo = quantas > 1 ? `${quantas} conquistas novas` : "Conquista nova";
  if (compacto)
    return (
      <button
        type="button"
        onClick={abrir}
        className={cn(
          "animate-enter flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[var(--destaque)] pr-3 pl-1.5 text-sm font-semibold text-[var(--destaque-foreground)] shadow-[0_3px_0_0_color-mix(in_oklch,var(--destaque),black_28%)] outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-[2px] active:shadow-none",
          className
        )}
      >
        <span aria-hidden className="cq-espia grid size-8 shrink-0 place-items-center rounded-full bg-white/70">
          <ConquistaEmblema
            glifo={festa.glifo}
            tom={festa.tom}
            size={26}
            estado="futuro"
            className="opacity-70! brightness-0 grayscale-0!"
          />
        </span>
        {titulo}
      </button>
    );
  return (
    <button
      type="button"
      onClick={abrir}
      className={cn(
        "animate-enter flex min-h-18 w-full cursor-pointer items-center gap-4 rounded-xl bg-[var(--destaque)] px-4 py-3 text-left text-[var(--destaque-foreground)] shadow-[0_3px_0_0_color-mix(in_oklch,var(--destaque),black_28%)] outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-[2px] active:shadow-none",
        className
      )}
    >
      <span aria-hidden className="cq-espia grid size-14 shrink-0 place-items-center rounded-full bg-white/70">
        <ConquistaEmblema
          glifo={festa.glifo}
          tom={festa.tom}
          size={44}
          estado="futuro"
          className="opacity-70! brightness-0 grayscale-0!"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-semibold tracking-tight">
          {titulo}
        </span>
        <span className="mt-0.5 block text-sm">Toque para abrir</span>
      </span>
      <CaretRight size={20} weight="bold" aria-hidden className="shrink-0" />
    </button>
  );
}
