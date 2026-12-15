"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarBlank,
  DotsThreeVertical,
  PencilSimple,
} from "@phosphor-icons/react";
import { EditarLinkDialog } from "@/components/editar-link-dialog";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Menu de ações secundárias no canto superior direito do card de próximo encontro:
 *  mantém o card com um único CTA visível nas ações e concentra a edição do link
 *  (reusando o mesmo EditarLinkDialog controlado) e o atalho pra agenda. */
export function ProximoEncontroMenu({
  encontroId,
  linkAtual,
  linkEditavel,
  agendaHref,
}: {
  encontroId: string;
  linkAtual: string | null;
  linkEditavel: boolean;
  /** Atalho real para a agenda; omitido quando "Ver na agenda" já é o CTA do card. */
  agendaHref?: string | null;
}) {
  const [linkOpen, setLinkOpen] = useState(false);

  if (!linkEditavel && !agendaHref) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Opções do encontro"
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "-mt-2.5 -mr-2 -mb-2 shrink-0 text-muted-foreground hover:bg-foreground/10 hover:text-foreground aria-expanded:bg-foreground/10 aria-expanded:text-foreground sm:-mt-2 sm:-mr-2"
          )}
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {linkEditavel && (
            <DropdownMenuItem
              aria-haspopup="dialog"
              className="min-h-11 px-2.5 md:pointer-fine:min-h-8 md:pointer-fine:px-2"
              onClick={() => setLinkOpen(true)}
            >
              <PencilSimple
                size={16}
                className="shrink-0 text-muted-foreground"
                aria-hidden
              />
              {linkAtual
                ? "Trocar link da chamada"
                : "Adicionar link da chamada"}
            </DropdownMenuItem>
          )}
          {agendaHref && (
            <DropdownMenuItem
              className="min-h-11 px-2.5 md:pointer-fine:min-h-8 md:pointer-fine:px-2"
              render={<Link href={agendaHref} />}
            >
              <CalendarBlank
                size={16}
                className="shrink-0 text-muted-foreground"
                aria-hidden
              />
              Ver na agenda
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {linkEditavel && (
        <EditarLinkDialog
          encontroId={encontroId}
          linkAtual={linkAtual}
          trigger={null}
          open={linkOpen}
          onOpenChange={setLinkOpen}
        />
      )}
    </>
  );
}
