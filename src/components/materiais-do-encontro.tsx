import Link from "next/link";
import { BookOpen, CaretDown } from "@phosphor-icons/react/dist/ssr";

/** Roteiro e materiais do próximo encontro quando a dupla não tem plano (com
 *  plano, a mesma lista mora dentro do bloco do combinado). */
export function MateriaisDoEncontro({
  rotulo,
  materiais,
}: {
  /** "do 5º encontro", "da sessão 2" */
  rotulo: string;
  materiais: { href: string; titulo: string }[];
}) {
  return (
    <details className="group/mat">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <BookOpen aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">Roteiro e materiais {rotulo}</span>
        <CaretDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open/mat:rotate-180"
        />
      </summary>
      <ul className="mt-1.5 space-y-1 text-sm">
        {materiais.map((m) => (
          <li key={m.href}>
            <Link
              href={m.href}
              className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
            >
              {m.titulo}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
