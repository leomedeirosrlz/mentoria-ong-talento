import Link from "next/link";
import { cn } from "@/lib/utils";

/** Rodapé institucional. `light` (padrão): hairline + muted, usado nas
 *  páginas públicas (login, /f, /assinar/[token], /privacidade, /termos).
 *  `ink`: faixa escura full-bleed com filete lime no topo — marca o fim da
 *  página no app-shell; o max-w do conteúdo e o padding-bottom mobile (a faixa
 *  escura encosta na bottom-nav) moram dentro do próprio bloco. */
export function SiteFooter({
  className,
  tone = "light",
  linksLegais = true,
}: {
  className?: string;
  tone?: "light" | "ink";
  /** No /login os links de Termos e Privacidade já ficam no aviso de
   *  consentimento logo acima do rodapé — omitir aqui evita duplicar 4 links
   *  legais na mesma dobra. Nas demais páginas públicas o padrão mantém o par. */
  linksLegais?: boolean;
}) {
  if (tone === "ink") {
    return (
      <footer
        className={cn(
          "border-t-2 border-[var(--brand-lime)] bg-[var(--brand-ink)]",
          className
        )}
      >
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:pb-6 xl:max-w-6xl 2xl:max-w-7xl">
          <p className="flex items-center gap-2.5">
            {/* wordmark em texto puro — a mesma construção do header dos
                e-mails e do /logo-realiza.png da sidebar (REALIZA claro +
                ponto amarelo + VC lime) */}
            <span className="text-sm font-black italic tracking-tight">
              <span className="text-white">REALIZA</span>
              <span className="text-[var(--role-mentorado)]">.</span>
              <span className="text-[var(--brand-lime)]">VC</span>
            </span>
            <span className="text-xs not-italic text-white/50">
              Programa de Mentoria Social
            </span>
          </p>
          <nav
            aria-label="Rodapé"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/60"
          >
            {/* --ring padrão falha sobre ink — o ring do foco usa lime.
                min-h-11 mobile/tablet / min-h-8 desktop com ponteiro fino:
                o link text-xs sozinho ficava abaixo até do mínimo AA (24px) */}
            <Link
              href="/termos"
              className="inline-flex min-h-11 md:pointer-fine:min-h-8 items-center rounded-sm underline-offset-2 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-[var(--brand-lime)]"
            >
              Termos de uso
            </Link>
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 md:pointer-fine:min-h-8 items-center rounded-sm underline-offset-2 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-[var(--brand-lime)]"
            >
              Privacidade e LGPD
            </Link>
            <a
              href="mailto:mentoria@realiza.vc"
              className="inline-flex min-h-11 md:pointer-fine:min-h-8 items-center rounded-sm underline-offset-2 outline-none transition-colors hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-[var(--brand-lime)]"
            >
              mentoria@realiza.vc
            </a>
          </nav>
        </div>
      </footer>
    );
  }

  const linkLightCls =
    "inline-flex min-h-11 md:pointer-fine:min-h-8 items-center rounded-sm text-muted-foreground underline decoration-muted-foreground/45 underline-offset-4 outline-none transition-colors hover:text-foreground hover:decoration-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

  if (!linksLegais) {
    return (
      <footer className={className}>
        <div className="flex flex-col items-center text-center text-xs text-muted-foreground lg:flex-row lg:justify-center lg:gap-x-2">
          <span className="pointer-events-none -mb-2 leading-5 lg:pointer-events-auto lg:mb-0">
            Realiza.vc · Programa de Mentoria Social
          </span>
          <span aria-hidden className="hidden text-muted-foreground/45 lg:inline">
            ·
          </span>
          <a href="mailto:mentoria@realiza.vc" className={linkLightCls}>
            mentoria@realiza.vc
          </a>
        </div>
      </footer>
    );
  }

  return (
    <footer className={className}>
      <div className="flex flex-col items-center text-center text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-4 sm:gap-y-1">
        <span className="pointer-events-none -mb-1.5 leading-5 sm:pointer-events-auto sm:mb-0">
          Realiza.vc · Programa de Mentoria Social
        </span>
        <nav
          aria-label="Rodapé"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0"
        >
          {/* min-h-11 mobile/tablet / min-h-8 desktop com ponteiro fino: os
              links text-xs ficavam abaixo até do mínimo AA (24px) */}
          <Link href="/termos" className={linkLightCls}>
            Termos de uso
          </Link>
          <Link href="/privacidade" className={linkLightCls}>
            Privacidade e LGPD
          </Link>
          <a href="mailto:mentoria@realiza.vc" className={linkLightCls}>
            mentoria@realiza.vc
          </a>
        </nav>
      </div>
    </footer>
  );
}
