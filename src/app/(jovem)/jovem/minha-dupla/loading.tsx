import { Skeleton } from "@/components/ui/skeleton";

// Espelho da Minha dupla: a pessoa com o WhatsApp e o próximo encontro.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="grid grid-cols-1 gap-5">
      <Skeleton className="h-7 w-32" />
      <div className="space-y-4 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]">
        <div className="flex items-center gap-4">
          <Skeleton className="size-18 rounded-full" />
          <Skeleton className="h-9 w-48" />
        </div>
        <Skeleton className="h-12 w-full rounded-lg" />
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
