"use client";

import { useEffect } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { hrefComGuia, type FatosGuia, type GuiaId } from "@/lib/guia-liza";
import { cn } from "@/lib/utils";
import { declararChegada } from "./loja";

/** A página diz "este guia, com estes fatos". Quem decide abrir é o host; as
 *  falas (DicaLiza) da mesma tela herdam os fatos. Um por página. */
export function GuiaAoChegar({
  guia,
  fatos,
}: {
  guia: GuiaId;
  fatos: FatosGuia;
}) {
  const chave = JSON.stringify(fatos);
  useEffect(
    () => declararChegada({ guia, fatos: JSON.parse(chave) }),
    [guia, chave]
  );
  return null;
}

/** Onde cada guia começa; `dupla` e `registrar` dependem de um id. */
const HREF_PADRAO = {
  inicio: "/",
  agendar: "/",
  apoio: "/",
  horarios: "/perfil#horarios",
  "jovem-inicio": "/jovem",
  "jovem-agenda": "/jovem/agenda",
  "jovem-agendar": "/jovem/agenda",
  "jovem-avaliar": "/jovem",
  "jovem-ajuda": "/jovem",
  "equipe-inicio": "/",
  "equipe-dupla": "/",
  "equipe-apoio": "/",
} as const;

type PropsMeMostra = {
  children?: React.ReactNode;
  className?: string;
  "aria-label"?: string;
} & (
  | { guia: keyof typeof HREF_PADRAO; href?: string }
  | { guia: "dupla" | "registrar"; href: string }
);

export function MeMostra({
  guia,
  href,
  children = "Me mostra",
  className,
  ...resto
}: PropsMeMostra) {
  const destino = href ?? HREF_PADRAO[guia as keyof typeof HREF_PADRAO];
  return (
    <Link
      {...resto}
      href={hrefComGuia(destino, guia)}
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "min-h-11 md:pointer-fine:min-h-9",
        className
      )}
    >
      {children}
    </Link>
  );
}
