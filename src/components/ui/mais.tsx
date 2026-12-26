"use client";

import type { ReactNode } from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import { CaretDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** O que saiu do primeiro olhar mora aqui: uma linha com nome claro que abre
 *  no lugar. `resumo` diz o que tem dentro sem precisar abrir ("3 pessoas"). */
export function Mais({
  rotulo,
  resumo,
  aberto = false,
  className,
  children,
}: {
  rotulo: string;
  resumo?: ReactNode;
  aberto?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Collapsible.Root defaultOpen={aberto} className={className}>
      <Collapsible.Trigger className="group flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg text-left text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <span>{rotulo}</span>
        {resumo != null && <span className="min-w-0 truncate text-muted-foreground">{resumo}</span>}
        <CaretDown
          size={14}
          aria-hidden
          className="ml-auto shrink-0 text-muted-foreground transition-transform duration-150 ease-snappy group-data-[panel-open]:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Panel
        keepMounted
        className={cn("collapsible-motion [&[hidden]:not([hidden='until-found'])]:hidden")}
      >
        <div className="pt-1 pb-3">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
