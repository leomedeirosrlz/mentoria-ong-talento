import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /ia: título, abas, veredito, o que falhou e as dobras.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-11 w-full" />
      <div className="space-y-2">
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}
