import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { DocBlocos } from "./material-documento";
import type { DocBloco } from "@/lib/materiais-documentos";

/** Leitura de um documento do plano (roteiro semanal ou o combinado) —
 *  o mesmo corpo de doc dos materiais (DocBlocos) sob um título simples,
 *  sem sumário lateral: os docs gerados são de uma tela só. */
export function RoteiroDoc({
  kicker,
  titulo,
  destaque,
  meta,
  blocos,
  voltar,
  children,
}: {
  kicker: string;
  titulo: string;
  destaque?: ReactNode;
  meta?: ReactNode;
  blocos: DocBloco[];
  voltar: { href: string; rotulo: string };
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 pb-10">
      <Link
        href={voltar.href}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
      >
        <ArrowLeft size={14} aria-hidden />
        {voltar.rotulo}
      </Link>
      <header className="space-y-1.5">
        <p className="text-sm text-muted-foreground">{kicker}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {/* o título vem como "Mentor × Jovem"; por extenso lê melhor */}
          {titulo.replace(" × ", " e ")}
        </h1>
        {destaque ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {destaque}
          </p>
        ) : null}
        {meta ? <p className="text-xs text-muted-foreground">{meta}</p> : null}
      </header>
      {children}
      <DocBlocos blocos={blocos} tom="lima" />
    </div>
  );
}
