import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="grid grid-cols-1 gap-6">
      <header>
        <Skeleton className="h-7 w-36" />
        <Skeleton className="mt-1.5 h-4 w-80 max-w-full" />
        <Skeleton className="mt-1 h-4 w-64 max-w-full" />
      </header>

      <section className="space-y-3">
        <Skeleton className="h-5 w-32" />
        <div className="space-y-3 max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-5 sm:shadow-[var(--shadow-border)]">
          <div className="flex items-start gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-52 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
      </section>

      <section className="space-y-3">
        <Skeleton className="h-5 w-44" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex flex-col gap-3 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="size-11 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3.5 w-44 max-w-full" />
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
              <Skeleton className="mt-auto h-11 w-full rounded-lg md:pointer-fine:h-7" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
