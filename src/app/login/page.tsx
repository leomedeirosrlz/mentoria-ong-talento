import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { sharedOg } from "@/lib/og";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteFooter } from "@/components/site-footer";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Entrar",
  // canonical consolida as variantes ?next=… que o middleware propaga
  alternates: { canonical: "/login" },
  openGraph: { ...sharedOg, url: "/login" },
};

// useSearchParams no LoginForm tira a página do prerender — sem fallback o
// primeiro paint sai em branco até hidratar. O skeleton espelha a anatomia do form: header real
// (logo + título são estáticos, zero CLS), o seletor de modo h-11, o campo
// de e-mail e o CTA w-full; o rodapé real fecha o quadro.
function LoginFallback() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="flex min-h-[100dvh] flex-col bg-background lg:pl-[50%]"
    >
      {/* espelha o LoginHero: painel ink fixo ocupando a metade esquerda em
          lg+ — wordmark real centralizado, glow lime, headline e a mesma
          colagem de 4 fotos em skeleton */}
      <aside
        aria-hidden="true"
        className="fixed inset-y-0 left-0 hidden w-1/2 flex-col overflow-hidden bg-[var(--brand-ink)] p-10 lg:flex xl:p-14"
      >
        <div className="pointer-events-none absolute left-1/2 top-4 size-80 -translate-x-1/2 rounded-full bg-[var(--brand-lime)]/15 blur-3xl" />
        <div className="relative mt-3 text-center">
          <p className="text-4xl font-black italic tracking-tight xl:text-5xl">
            <span className="text-white">REALIZA</span>
            <span className="text-[var(--role-mentorado)]">.</span>
            <span className="text-[var(--brand-lime)]">VC</span>
          </p>
          <Skeleton className="mx-auto mt-3 h-4 w-52 bg-white/10" />
          <Skeleton className="mx-auto mt-6 h-7 w-3/5 bg-white/10" />
        </div>
        <div className="relative mt-4 min-h-0 flex-1">
          <Skeleton className="absolute left-0 top-[2%] aspect-[16/10] w-[44%] rotate-[-4deg] rounded-2xl bg-white/10" />
          <Skeleton className="absolute right-[1%] top-0 aspect-[3/4] w-[29%] rotate-[3deg] rounded-2xl bg-white/10" />
          <Skeleton className="absolute bottom-[10%] left-[4%] aspect-[3/4] w-[30%] rotate-[2.5deg] rounded-2xl bg-white/10" />
          <Skeleton className="absolute bottom-0 right-[5%] aspect-[16/10] w-[57%] rotate-[-2.5deg] rounded-2xl bg-white/10" />
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Skeleton className="h-7 w-24 rounded-full bg-white/10" />
          <Skeleton className="h-7 w-20 rounded-full bg-white/10" />
          <Skeleton className="h-7 w-16 rounded-full bg-white/10" />
        </div>
      </aside>
      {/* banda mobile: mesmo gradiente ink→verde, wordmark real e a
          colagem de 3 fotos em skeleton */}
      <div className="relative overflow-hidden bg-[linear-gradient(165deg,var(--brand-ink),color-mix(in_srgb,var(--brand-ink)_80%,var(--brand-lime)))] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-center sm:px-6 sm:pb-5 sm:pt-[calc(1.25rem+env(safe-area-inset-top))] lg:hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-12 left-1/2 size-72 -translate-x-1/2 rounded-full bg-[var(--brand-lime)]/20 blur-3xl"
        />
        <p className="relative text-2xl font-black italic tracking-tight sm:text-3xl">
          <span className="text-white">REALIZA</span>
          <span className="text-[var(--role-mentorado)]">.</span>
          <span className="text-[var(--brand-lime)]">VC</span>
        </p>
        <p className="relative mt-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60 sm:mt-1.5">
          Programa de Mentoria Social
        </p>
        <div className="relative mx-auto mt-2.5 flex max-w-md items-end justify-center gap-2.5 sm:mt-4 sm:gap-3">
          <Skeleton className="h-[74px] w-[42%] rotate-[-2deg] rounded-xl bg-white/10 sm:h-28 sm:w-[46%] sm:rounded-2xl" />
          <Skeleton className="h-[74px] w-[29%] rotate-[2.5deg] rounded-xl bg-white/10 sm:h-28 sm:w-[27%] sm:rounded-2xl" />
          <Skeleton className="h-[74px] w-[29%] rotate-[-3deg] rounded-xl bg-white/10 sm:h-28 sm:w-[27%] sm:rounded-2xl" />
        </div>
      </div>
      <div className="m-auto w-full max-w-sm pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pt-5 lg:max-w-md lg:pt-0">
        <div className="lg:mb-8">
          <h1 className="text-xl font-semibold tracking-tight max-lg:sr-only">Entrar</h1>
          <p className="mt-1.5 hidden text-sm text-muted-foreground lg:block">
            Use o e-mail cadastrado no programa.
          </p>
        </div>
        <div className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6">
          <Skeleton className="h-11 w-full rounded-xl md:h-10" />
          <div className="mt-3 space-y-2.5 sm:mt-5 sm:space-y-4">
            <div className="space-y-1 sm:space-y-2">
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-11 w-full md:h-8" />
            </div>
            <Skeleton className="h-11 w-full rounded-lg md:h-8" />
          </div>
          <div className="my-2.5 flex items-center gap-3 sm:my-5">
            <Skeleton className="h-px flex-1" />
            <Skeleton className="h-3 w-4" />
            <Skeleton className="h-px flex-1" />
          </div>
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
        <p className="mt-2.5 text-center text-xs text-muted-foreground sm:mt-4">
          <span className="pointer-events-none block -mb-2.5 leading-5 md:pointer-fine:mb-0">
            Ao continuar, você concorda com os
          </span>{" "}
          <span className="inline-flex flex-wrap items-center justify-center gap-x-1">
            <Link
              href="/termos"
              className="inline-flex min-h-11 items-center rounded-sm px-0.5 font-medium text-foreground underline decoration-foreground/60 underline-offset-4 outline-none transition-colors hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-0 md:pointer-fine:px-0"
            >
              Termos de Uso
            </Link>{" "}
            <span>e a</span>{" "}
            <span className="inline-flex items-center">
              <Link
                href="/privacidade"
                className="inline-flex min-h-11 items-center rounded-sm pl-0.5 font-medium text-foreground underline decoration-foreground/60 underline-offset-4 outline-none transition-colors hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-0 md:pointer-fine:pl-0"
              >
                Política de Privacidade
              </Link>
              .
            </span>
          </span>
        </p>
        <SiteFooter
          linksLegais={false}
          className="mt-1 border-t border-border/50 pt-2 sm:mt-2 sm:pt-3.5 md:pointer-fine:mt-5 md:pointer-fine:pt-4"
        />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}
