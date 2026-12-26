import { Skeleton } from "@/components/ui/skeleton";

// Espelho da lista de turmas: título e um cartão por turma.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <Skeleton className="h-7 w-56" />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1].map((i) => (
          <li key={i}>
            <Skeleton className="h-44 rounded-xl" />
          </li>
        ))}
      </ul>
    </div>
  );
}
