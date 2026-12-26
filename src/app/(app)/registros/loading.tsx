import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /registros: título, placar, busca, quem falta registrar, gráficos
// recolhidos e a lista com o registro ao lado.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="mx-auto max-w-5xl space-y-5">
      <div className="flex min-h-11 items-center">
        <Skeleton className="h-6 w-28" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[4.75rem] rounded-xl sm:h-20 sm:flex-1" />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-11 flex-1 rounded-lg sm:max-w-md md:h-9" />
        <Skeleton className="h-11 w-24 rounded-lg md:h-9" />
      </div>
      <div>
        <Skeleton className="h-6 w-36" />
        <div className="mt-2 divide-y divide-border/60 rounded-xl bg-card px-4 shadow-[var(--shadow-border)]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between py-3">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-8 w-28" />
            </div>
          ))}
        </div>
      </div>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-6 w-56" />
      <div className="grid gap-4 lg:grid-cols-[minmax(17rem,2fr)_minmax(0,3fr)]">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="hidden h-64 rounded-xl lg:block" />
      </div>
    </div>
  );
}
