import { Skeleton } from "@/components/ui/skeleton";
import { SiteFooter } from "@/components/site-footer";
import { Logo } from "@/components/logo";

// /resumo/[slug] abre em senha, aviso ou relatório: o esqueleto não promete
// nenhum dos três.
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="flex min-h-[100dvh] flex-col"
    >
      <main className="grid flex-1 place-items-center px-4 py-8 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="w-full max-w-md">
          <Logo size="lg" />
          <div className="mt-6 rounded-xl bg-card p-6 shadow-[var(--shadow-border)]">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-11 w-full rounded-lg" />
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
