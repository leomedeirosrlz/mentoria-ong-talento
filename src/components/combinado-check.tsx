"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CaretRight } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";

import { toggleEncaminhamento } from "@/lib/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** Item "combinado aberto" da home do mentor: marca feito na hora (o mesmo
 *  toggleEncaminhamento da ficha) e o texto abre o item na ficha. Só a caixa
 *  marca: tocar no texto pra ler não pode concluir o combinado sem querer. */
export function CombinadoCheck({
  id,
  duplaId,
  descricao,
  prazoLabel,
  vencido,
}: {
  id: string;
  duplaId: string;
  descricao: string;
  /** já formatado ("até 12/03") ou null quando o combinado não tem prazo */
  prazoLabel: string | null;
  vencido: boolean;
}) {
  const router = useRouter();
  const [feito, setFeito] = useState(false);
  const [pending, start] = useTransition();

  return (
    <li className={cn("flex items-start gap-1", pending && "opacity-60")}>
      <label className="group -ml-3 grid size-11 shrink-0 cursor-pointer place-items-center md:-ml-2 md:pointer-fine:size-8">
        <Checkbox
          checked={feito}
          disabled={pending}
          aria-label={`Marcar como feito: ${descricao}`}
          onCheckedChange={() => {
            if (feito) return; // já fechado — o refresh remove da lista
            setFeito(true);
            start(async () => {
              try {
                const res = await toggleEncaminhamento(id, true, duplaId);
                if (res?.error) {
                  setFeito(false);
                  toast.error(res.error);
                } else router.refresh();
              } catch {
                setFeito(false);
                toast.error("Sem conexão. Tente de novo.");
              }
            });
          }}
          className="group-hover:border-foreground"
        />
      </label>
      <Link
        href={`/duplas/${duplaId}#combinado-${id}`}
        prefetch={false}
        className="group flex min-h-11 min-w-0 flex-1 items-start gap-2 rounded-md py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 md:pointer-fine:py-1.5"
      >
        <span className="min-w-0 flex-1 break-words group-hover:underline group-hover:underline-offset-2">
          {descricao}
          {prazoLabel && (
            <span
              className={cn(
                vencido
                  ? "font-medium text-[var(--danger-text)]"
                  : "text-muted-foreground"
              )}
            >
              {" "}
              · {prazoLabel}
              {vencido ? " (vencido)" : ""}
            </span>
          )}
        </span>
        <CaretRight
          size={14}
          aria-hidden
          className="mt-0.5 shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}
