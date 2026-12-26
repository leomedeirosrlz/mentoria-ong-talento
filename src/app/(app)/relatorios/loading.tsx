import { Skeleton } from "@/components/ui/skeleton";

// Espelho de /relatorios: título, escolha da planilha, contagem com o botão de
// baixar e a tabela.
export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-5">
      <Skeleton className="h-7 w-28" />
      <div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-32 rounded-xl" />
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
        <Skeleton className="mt-2 h-8 w-full max-w-xl" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Skeleton className="h-9 w-40" />
          <Skeleton className="mt-1 h-4 w-52" />
        </div>
        <Skeleton className="h-11 w-72 max-w-full rounded-lg md:h-9" />
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}
