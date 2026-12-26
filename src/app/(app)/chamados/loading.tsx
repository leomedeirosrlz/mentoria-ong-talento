import { Skeleton } from "@/components/ui/skeleton";

// Espelho do ChamadosApp na visão da equipe (o caso comum desta rota):
// barra de busca + filtros + "Novo chamado", abas de recorte e linhas da
// fila. Só aparece na entrada da rota: trocar `?c=` é transição e mantém a
// tela anterior.
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="mx-auto w-full max-w-6xl"
    >
      <header className="mb-5">
        <Skeleton className="h-9 w-44 sm:h-10" />
      </header>

      <div className="max-w-3xl">
        {/* ===== fila ===== */}
        <section className="min-w-0">
          {/* busca + filtros; "Novo chamado" só a partir de md (no celular
              ele flutua na zona do polegar) */}
          <div className="mb-3 flex items-center gap-2">
            <Skeleton className="h-11 min-w-0 flex-1 rounded-lg md:pointer-fine:h-9" />
            <Skeleton className="size-11 shrink-0 rounded-lg md:pointer-fine:size-9" />
            <Skeleton className="h-9 w-36 shrink-0 rounded-lg max-md:hidden" />
          </div>
          {/* abas Sem dono · Meus · Todos */}
          <div className="mb-3 flex gap-0.5 rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)]">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex min-h-11 flex-1 items-center justify-center md:pointer-fine:min-h-8"
              >
                <Skeleton className="h-3.5 w-16 bg-background/70" />
              </div>
            ))}
          </div>
          {/* linhas: assunto + meta com o status à direita */}
          <ul className="max-sm:divide-y max-sm:divide-border/60 sm:space-y-1.5">
            {["w-3/4", "w-2/3", "w-4/5", "w-1/2", "w-3/5", "w-2/3"].map(
              (w, i) => (
                <li
                  key={i}
                  className="py-3 sm:rounded-xl sm:bg-card sm:px-4 sm:shadow-[var(--shadow-border)]"
                >
                  <Skeleton className={`h-4 ${w}`} />
                  <div className="mt-1.5 flex items-center gap-2">
                    <Skeleton className="h-3 w-2/5" />
                    <Skeleton className="ml-auto h-5 w-20 shrink-0 rounded-full" />
                  </div>
                </li>
              )
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
