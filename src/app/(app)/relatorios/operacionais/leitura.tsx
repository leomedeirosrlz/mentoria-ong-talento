import Link from "next/link";
import { cn } from "@/lib/utils";
import { Mais } from "@/components/ui/mais";
import type { Achado, TomAchado } from "@/lib/relatorios/leituras";

const TOM: Record<TomAchado, { rotulo: string; cls: string }> = {
  risco: { rotulo: "Urgente", cls: "text-[var(--danger-text)]" },
  atencao: { rotulo: "Atenção", cls: "text-[var(--warn-text)]" },
  info: { rotulo: "De olho", cls: "text-[var(--info-text)]" },
  ok: { rotulo: "Em dia", cls: "text-[var(--ok-text)]" },
};

/** A régua determinística em até três linhas: o que é, quanto e para onde
 *  ir. O porquê e o que fazer ficam recolhidos, junto dos demais achados. */
export function Leitura({
  achados,
  ocultar,
}: {
  achados: Achado[];
  /** achados que o placar já diz: saem das linhas, seguem no "por que" */
  ocultar?: (a: Achado) => boolean;
}) {
  if (achados.length === 0) return null;
  const linhas = achados.filter((a) => !ocultar?.(a)).slice(0, 3);
  return (
    <section aria-label="Leitura da seção">
      <h2 className={linhas.length ? "text-lg font-semibold tracking-tight" : "sr-only"}>
        Leitura
      </h2>
      <ol className="mt-1 divide-y divide-border/60">
        {linhas.map((a, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
            <span className={cn("w-16 shrink-0 text-xs", TOM[a.tom].cls)}>
              {TOM[a.tom].rotulo}
            </span>
            <p className="min-w-0 flex-1 basis-48 text-sm">
              {a.titulo}
              <span className="block text-xs text-muted-foreground">{a.metrica}</span>
            </p>
            {a.acao && (
              <Link
                href={a.acao.href}
                className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
              >
                {a.acao.rotulo}
              </Link>
            )}
          </li>
        ))}
      </ol>
      <Mais rotulo="Por que e o que fazer">
        <dl className="space-y-3 text-sm">
          {achados.map((a, i) => (
            <div key={i}>
              <dt>{a.titulo}</dt>
              <dd className="mt-0.5 text-muted-foreground">
                {a.porque}. {a.intervencao}.
                {a.acao && (
                  <Link
                    href={a.acao.href}
                    className="ml-1 inline-flex min-h-11 items-center text-foreground underline underline-offset-4"
                  >
                    {a.acao.rotulo}
                  </Link>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Mais>
    </section>
  );
}
