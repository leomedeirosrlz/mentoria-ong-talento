"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ArrowRight, CaretDown } from "@phosphor-icons/react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ContatoLinha } from "@/components/jovem-rede";
import { avatarPublicUrl } from "@/lib/avatar";
import type { JovemContato } from "@/lib/types";

/** "Sua rede" em uma linha: os rostos e quantas são. A dupla já tem tela
 *  própria, então os canais só aparecem no toque. */
export function Rede({
  pessoas,
  nomeJovem,
}: {
  pessoas: { contato: JovemContato; selo: string | null; vinculo: string | null }[];
  nomeJovem: string;
}) {
  return (
    <Collapsible.Root
      render={<section aria-labelledby="sua-rede-titulo" />}
      className="rounded-xl bg-card px-4 shadow-[var(--shadow-border)] sm:px-6"
    >
      <h2 id="sua-rede-titulo">
        <Collapsible.Trigger className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="text-lg font-semibold tracking-tight">Sua rede</span>
          <span aria-hidden className="ml-auto flex -space-x-2">
            {pessoas.slice(0, 3).map(({ contato: c }) => (
              <Avatar
                key={`${c.papel}-${c.id}`}
                nome={c.nome_social || c.nome || "?"}
                src={c.avatar_path ? avatarPublicUrl(c.avatar_path) : null}
                size={28}
                className="ring-2 ring-card"
              />
            ))}
          </span>
          <span className={pessoas.length ? "text-sm" : "ml-auto text-sm"}>
            {pessoas.length === 1 ? "1 pessoa" : `${pessoas.length} pessoas`}
          </span>
          <CaretDown
            size={14}
            aria-hidden
            className="shrink-0 text-muted-foreground transition-transform duration-150 group-data-[panel-open]:rotate-180"
          />
        </Collapsible.Trigger>
      </h2>
      <Collapsible.Panel className="collapsible-motion [&[hidden]:not([hidden='until-found'])]:hidden">
        <div className="px-0.5 pb-3">
          {pessoas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Quando a sua rede se formar, as pessoas aparecem aqui.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {pessoas.map(({ contato: c, selo, vinculo }) => (
                <ContatoLinha
                  key={`${c.papel}-${c.id}`}
                  c={c}
                  selo={selo}
                  vinculo={vinculo}
                  nomeJovem={nomeJovem}
                />
              ))}
            </ul>
          )}
          <Link
            href="/jovem/especialistas"
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm"
          >
            Conhecer especialistas
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
