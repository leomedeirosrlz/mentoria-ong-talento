import { Skeleton } from "@/components/ui/skeleton";

/** Esqueleto sem forma de tela: pra rota que muda conforme quem abre, ou que
 *  não tem loading próprio e herdaria o de outra. */
export function EsqueletoNeutro() {
  return (
    // a altura segura o rodapé fora da tela: curto demais, ele aparecia no
    // meio e pulava quando o conteúdo entrava
    <div role="status" aria-label="Carregando" className="min-h-dvh space-y-6">
      <header>
        <Skeleton className="h-8 w-48 max-w-full" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      </header>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5"
        >
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-3/5" />
        </div>
      ))}
    </div>
  );
}
