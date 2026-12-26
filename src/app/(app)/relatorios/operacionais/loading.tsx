import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /relatorios/operacionais: voltar e título, abas, recorte de
// turma, placar, gráfico e a fila.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-6">
      <header>
        <Skeleton className="h-4 w-16" />
        <Skeleton className="mt-2 h-6 w-48" />
      </header>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-9 w-80 max-w-full rounded-full" />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl sm:flex-1" />
        ))}
      </div>
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
