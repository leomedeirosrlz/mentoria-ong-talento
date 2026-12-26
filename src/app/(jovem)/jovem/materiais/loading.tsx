import { Skeleton } from "@/components/ui/skeleton";

// Espelho de Materiais: busca, o que fazer, instrumentos e acervo.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-12 w-full max-w-xl rounded-lg" />
      <Skeleton className="h-5 w-48" />
      {[0, 1].map((s) => (
        <div key={s} className="space-y-3">
          <Skeleton className="h-6 w-40" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  );
}
