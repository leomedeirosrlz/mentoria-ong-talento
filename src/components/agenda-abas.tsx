"use client";

import type { KeyboardEvent } from "react";
import { useRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useFadeX } from "@/lib/use-fade-x";
import { PAINEL_AGENDA } from "@/lib/agenda-abas";

/** O alternador de visão da agenda — UM por página, no header.
 *
 *  É link (cada modo entra no histórico e o `?aba=`/`?visao=` é a fonte da
 *  verdade), mas com a mecânica de um tablist de verdade: `aria-selected`,
 *  `aria-controls` pro painel (`PAINEL_AGENDA`, renderizado pela página) e
 *  tabindex rotativo — só a aba ativa é parada de Tab, setas/Home/End movem o
 *  foco e ativam. Abaixo de `sm` a barra rola na horizontal com alvos de
 *  44px; nunca quebra em duas linhas.
 *
 *  Com menos de duas abas o controle não tem o que alternar e some (o
 *  especialista puro, por exemplo: a agenda dele é uma superfície só). */
export function AbasAgenda({
  abas,
  ativa,
  painelId = PAINEL_AGENDA,
  idPrefix = "aba-agenda",
  ariaLabel = "Modos da agenda",
  neutra = false,
}: {
  abas: { id: string; rotulo: string; href: string }[];
  ativa: string;
  painelId?: string;
  idPrefix?: string;
  ariaLabel?: string;
  /** Aba ativa em fundo de cartão, como na ficha da dupla — pra telas em que
   *  o lima é da ação (visões do mentor). */
  neutra?: boolean;
}) {
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const { ref, maskStyle } = useFadeX<HTMLDivElement>();
  if (abas.length < 2) return null;

  // a aba ativa é a única parada de Tab; se o id não estiver na lista (param
  // inesperado) a primeira assume pra barra não virar armadilha de foco
  const indiceAtivo = Math.max(
    0,
    abas.findIndex((a) => a.id === ativa)
  );

  function onKeyDown(e: KeyboardEvent<HTMLAnchorElement>, i: number) {
    let proximo: number | null = null;
    if (e.key === "ArrowRight") proximo = (i + 1) % abas.length;
    else if (e.key === "ArrowLeft") proximo = (i - 1 + abas.length) % abas.length;
    else if (e.key === "Home") proximo = 0;
    else if (e.key === "End") proximo = abas.length - 1;
    if (proximo == null) return;
    e.preventDefault();
    const alvo = refs.current[abas[proximo]!.id];
    alvo?.focus();
    // o clique do Link é quem navega — ativação automática, como no tablist
    alvo?.click();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-rubber-x=""
      ref={ref}
      style={maskStyle}
      className="flex w-fit max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {abas.map((aba, i) => {
        const selecionada = aba.id === ativa;
        return (
          <Link
            key={aba.id}
            ref={(el) => {
              refs.current[aba.id] = el;
            }}
            id={`${idPrefix}-${aba.id}`}
            role="tab"
            aria-selected={selecionada}
            aria-controls={painelId}
            tabIndex={i === indiceAtivo ? 0 : -1}
            href={aba.href}
            prefetch={false}
            scroll={false}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background md:pointer-fine:min-h-8 sm:px-3",
              selecionada && neutra
                ? "bg-(--tecla-fundo) font-semibold text-foreground shadow-[var(--tecla)]"
                : selecionada
                  ? // lima da marca = item ativo (mesma régua da nav): tinta
                  // sobre o preenchimento passa de 5:1, não é só um degrau
                  // de branco sobre o muted (que ficava em ~1.2:1)
                    "bg-[var(--brand-lime)] font-semibold text-[var(--brand-ink)] shadow-[var(--tecla-pilula)]"
                  : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
            )}
          >
            {aba.rotulo}
          </Link>
        );
      })}
    </div>
  );
}
