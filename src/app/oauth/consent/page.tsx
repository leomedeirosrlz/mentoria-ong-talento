import { Suspense } from "react";
import type { Metadata } from "next";
import { ConsentForm } from "./consent-form";

export const metadata: Metadata = {
  title: "Autorizar cliente MCP",
  robots: { index: false, follow: false },
};

// useSearchParams no form tira a página do prerender — o fallback é o
// estado de carregamento mínimo (sem flash de consentimento antes da
// sessão ser conferida).
export default function ConsentPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-10">
          <div role="status" aria-label="Carregando" className="rounded-xl bg-card p-6 shadow-[var(--shadow-border)]">
            <p className="text-sm text-muted-foreground">Carregando…</p>
          </div>
        </main>
      }
    >
      <ConsentForm />
    </Suspense>
  );
}
