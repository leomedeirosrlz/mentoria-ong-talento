import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { contextoPlano } from "@/lib/plano-servico";
import { getCicloEventos } from "@/lib/queries";
import { demoRole } from "@/lib/demo/mode";
import { demoDupla } from "@/lib/demo/queries";
import { docCombinadoProps } from "@/lib/plano-roteiros-servico";
import { RoteiroDoc } from "@/components/roteiro-doc";
import type { CicloEvento, Dupla } from "@/lib/types";

/** O documento do combinado (020, FR-001): render determinístico do
 *  escopo persistido — muda quando a versão muda, mesmo antes do aceite.
 *  `?v=N` lê uma versão fechada; sem parâmetro vale o plano em aberto. */

export async function generateMetadata(): Promise<Metadata> {
  return { title: "O plano" };
}

export default async function CombinadoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { id } = await params;
  const { v } = await searchParams;
  const versao = v != null && /^\d+$/.test(v) ? Number(v) : undefined;

  const papelDemo = await demoRole();
  let dupla: Dupla;
  if (papelDemo) {
    const d = demoDupla(papelDemo, id);
    if (!d) notFound();
    dupla = d;
  } else {
    const ctx = await contextoPlano(id, []);
    if ("error" in ctx) notFound();
    dupla = ctx.dupla;
  }

  const eventos = await getCicloEventos().catch(() => [] as CicloEvento[]);
  const doc = await docCombinadoProps(dupla, versao, eventos);
  if (!doc) {
    // versão pedida que não existe é 404; sem plano nenhum é só o começo
    if (versao != null) notFound();
    return (
      <div className="mx-auto w-full max-w-md space-y-3 py-10 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          Essa dupla ainda não tem um plano
        </h1>
        <p className="text-sm text-muted-foreground">
          O documento aparece aqui depois que um plano for combinado.
        </p>
        <Link
          href={`/duplas/${id}`}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
        >
          Voltar para a dupla
        </Link>
      </div>
    );
  }

  return (
    <RoteiroDoc
      kicker="Pra ficar em dia"
      titulo={doc.titulo}
      destaque="O ritmo e as datas que a dupla combinou."
      meta={doc.meta}
      blocos={doc.blocos}
      voltar={{ href: `/duplas/${id}#acordos`, rotulo: "Voltar para a dupla" }}
    />
  );
}
