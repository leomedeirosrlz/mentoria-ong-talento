import { Skeleton } from "@/components/ui/skeleton";

// Espelho do perfil: foto e nome, depois um grupo por linha.
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="mx-auto w-full max-w-2xl space-y-3"
    >
      <div className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6">
        <Skeleton className="size-20 rounded-full sm:size-24" />
        <Skeleton className="mt-3 h-9 w-56 max-w-full" />
        <Skeleton className="mt-2.5 h-4 w-64 max-w-full" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 rounded-xl" />
      ))}
    </div>
  );
}
