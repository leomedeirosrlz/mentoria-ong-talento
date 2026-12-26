import { Skeleton } from "@/components/ui/skeleton";

// Espelho do PDM: visão curta, meta da vez e as outras metas.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="grid grid-cols-1 gap-5">
      <Skeleton className="h-11 w-28 rounded-lg" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-10 w-4/5" />
      <Skeleton className="h-10 w-3/5" />
      <div className="space-y-3">
        <Skeleton className="h-5 w-40" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
