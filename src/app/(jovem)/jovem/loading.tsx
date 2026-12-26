import { Skeleton } from "@/components/ui/skeleton";

// Espelho do Início: saudação, próximo encontro e "Para fazer agora".
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="grid grid-cols-1 gap-5">
      <Skeleton className="h-6 w-28" />
      <div className="space-y-3 rounded-xl bg-[var(--destaque-suave)] p-5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-9 w-4/5" />
        <Skeleton className="h-11 w-full rounded-lg sm:w-44" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-5 w-40" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
