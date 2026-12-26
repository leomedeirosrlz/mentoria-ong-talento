import { Skeleton } from "@/components/ui/skeleton";

// Espelho do /jovem/perfil: foto e nome, conquistas, dados, rede e conta.
export default function Loading() {
  const cartao = "rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:px-6";
  const linhas = (n: number) =>
    Array.from({ length: n }, (_, i) => <Skeleton key={i} className="mt-4 h-5 w-full" />);
  return (
    <div role="status" aria-label="Carregando" className="mx-auto w-full max-w-5xl space-y-4">
      <header className="flex items-center gap-4">
        <Skeleton className="size-18 shrink-0 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-12 w-44" />
        </div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className={cartao}>
            <Skeleton className="h-6 w-40" />
            <div className="mt-4 flex items-center gap-4">
              <Skeleton className="size-19 shrink-0 rounded-[28%]" />
              <Skeleton className="h-9 w-44" />
            </div>
            {linhas(4)}
          </section>
          <section className={cartao}>
            <Skeleton className="h-6 w-28" />
            {linhas(9)}
          </section>
        </div>
        <div className="space-y-4">
          <section className={cartao}>
            <Skeleton className="h-6 w-full" />
          </section>
          <section className={cartao}>
            <Skeleton className="h-6 w-44" />
            {linhas(4)}
          </section>
        </div>
      </div>
    </div>
  );
}
