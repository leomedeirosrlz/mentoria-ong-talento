"use client";

import { useCallback, useRef, type RefObject } from "react";
import { ArrowClockwise } from "@phosphor-icons/react";
import { useRubberBand } from "@/lib/use-rubber-band";

/* Pull-to-refresh do topo da página (só mobile touch, o gesto nem engata
   em desktop sem touch). Dois papéis separados:
   - usePullToRefresh(mainRef): liga o rubber band com o reload e devolve
     a ref da pílula;
   - PullToRefreshIndicador: a pílula em si, controlada por DOM direto
     pelo hook (opacity/rotate/textContent) — zero setState por frame.

   Estados visuais via data-attributes que o hook liga/desliga:
   - repouso: opacity 0 (invisível, pointer-events-none);
   - puxando: ícone gira proporcional ao progresso, "Puxe para atualizar";
   - armado (data-armado): acento da marca + "Solte para atualizar";
   - disparado (data-atualizando): "Atualizando..." + spin contínuo. */

export function usePullToRefresh(mainRef: RefObject<HTMLElement | null>) {
  const indicadorRef = useRef<HTMLDivElement | null>(null);
  // reload de navegação — o F5 pedido: mesma semântica do browser, sem
  // passar por router nem estado React (a página inteira renasce)
  const aoAtualizar = useCallback(() => {
    window.location.reload();
  }, []);
  useRubberBand(mainRef, { aoAtualizar, indicador: indicadorRef });
  return indicadorRef;
}

export function PullToRefreshIndicador({
  indicadorRef,
}: {
  indicadorRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={indicadorRef}
      aria-hidden
      className="group pointer-events-none absolute left-1/2 top-2 z-30 -translate-x-1/2 opacity-0"
    >
      <div className="flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur transition-colors duration-150 group-data-[armado]:border-[var(--brand-lime)] group-data-[armado]:text-foreground">
        <span
          data-ptr-icon=""
          className="inline-flex text-foreground/70 group-data-[armado]:text-[var(--brand-ink)] group-data-[atualizando]:animate-spin"
        >
          <ArrowClockwise size={14} weight="bold" />
        </span>
        <span data-ptr-text="">Puxe para atualizar</span>
      </div>
    </div>
  );
}
