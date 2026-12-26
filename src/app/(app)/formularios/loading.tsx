import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /formularios: título com ação, cartões de duas linhas e a
// linha que abre os instrumentos do sistema.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-8 w-36 rounded-lg" />
      </header>
      <ul className="space-y-3">
        {[0, 1, 2].map((i) => (
          <li
            key={i}
            className="rounded-xl bg-card px-4 py-3.5 shadow-[var(--shadow-border)] sm:px-5"
          >
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="mt-2 h-4 w-1/3" />
          </li>
        ))}
      </ul>
      <Skeleton className="h-4 w-48" />
    </div>
  );
}
