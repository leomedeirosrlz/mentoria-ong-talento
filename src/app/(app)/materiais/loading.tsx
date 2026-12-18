import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /materiais: cabeçalho + ação, faixa de abas e o painel da aba
// padrão. Lista plana com divisória (mesmo critério da página real: sem
// caixa) — ícone + 2 barras de texto + ação à direita serve tanto pra
// Instrumentos quanto pra Biblioteca na vista Lista.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-2 h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-11 w-32 rounded-lg md:h-8" />
      </header>

      <div className="-mx-4 flex gap-2 border-b border-border/70 px-4 sm:mx-0 sm:px-0">
        <Skeleton className="my-2 h-7 w-24 rounded-md" />
        <Skeleton className="my-2 h-7 w-28 rounded-md" />
        <Skeleton className="my-2 h-7 w-28 rounded-md" />
      </div>

      <section>
        <Skeleton className="h-5 w-44" />
        <div className="mt-3 divide-y divide-border/60 border-t border-border/60">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-3.5">
              <Skeleton className="size-9 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="mt-1.5 h-3 w-3/5 max-w-full" />
              </div>
              <Skeleton className="h-8 w-20 shrink-0 rounded-md max-sm:hidden" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
