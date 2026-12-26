import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /materiais: título, busca, abas e uma lista plana.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="max-w-3xl space-y-4">
      <Skeleton className="h-7 w-52" />
      <Skeleton className="h-12 w-full max-w-xl rounded-lg" />
      <div className="-mx-4 flex gap-2 border-b border-border/70 px-4 sm:mx-0 sm:px-0">
        <Skeleton className="my-2 h-7 w-24 rounded-md" />
        <Skeleton className="my-2 h-7 w-28 rounded-md" />
      </div>
      <Skeleton className="h-8 w-4/5" />
      <Skeleton className="h-12 w-full rounded-lg sm:w-44" />
      <div className="divide-y divide-border/60 border-t border-border/60">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 py-3.5">
            <Skeleton className="size-5 shrink-0 rounded-md" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
