import { Skeleton } from "@/components/ui/skeleton";

// Espelho do detalhe do cronograma: Voltar, título com a semana, a linha que
// abre as duplas e o calendário oficial de eventos.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <Skeleton className="h-5 w-16" />

      <div>
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-2 h-6 w-56" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </div>

      <Skeleton className="h-4 w-48" />

      {/* calendário oficial — linhas de evento */}
      <div>
        <Skeleton className="h-4 w-64" />
        <div className="mt-3 overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
          {Array.from({ length: 8 }, (_, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 px-4 py-3 sm:px-5 ${i > 0 ? "border-t" : ""}`}
            >
              <Skeleton className="h-3 w-4" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-1 h-3 w-2/5" />
              </div>
              <Skeleton className="size-7 rounded-lg" />
              <Skeleton className="size-7 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
