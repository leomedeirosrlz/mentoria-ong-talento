import type { Metadata } from "next";
import Link from "next/link";
import { sharedOg } from "@/lib/og";
import {
  ANEXO_I_PARAGRAFOS,
  ANEXO_I_TITULO,
  CLAUSULAS_MENTORANDO,
  CLAUSULAS_TERMO,
  FECHO_MENTORANDO,
  FECHO_TERMO,
  MENTORANDO_TITULO,
  TERMO_TITULO,
} from "@/lib/documentos/texto";
import { SiteFooter } from "@/components/site-footer";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description:
    "Termos de Uso e condições de participação e voluntariado do Programa de Mentoria Social Realiza.vc.",
  alternates: { canonical: "/termos" },
  openGraph: { ...sharedOg, url: "/termos" },
};

export default function TermosPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between py-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6">
          {/* convenção logo→home (cai no /login pra anônimo) */}
          <Link
            href="/"
            className="inline-flex min-h-11 items-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Logo size="sm" />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Entrar
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 py-10 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Última atualização: setembro de 2026
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Termos de Uso
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Termos de Uso da plataforma do Programa de Mentoria Social mantida pelo{" "}
          <strong className="font-medium text-foreground">
            Instituto Realiza Você (Realiza.vc)
          </strong>
          , inscrito no CNPJ/ME sob o nº 53.034.217/0001-89, estabelecido na Rua
          dos Pinheiros n. 706, Casa 6, andar 2. O acesso e uso da plataforma
          regem-se pelos termos oficiais do programa abaixo, aplicáveis conforme
          o vínculo de cada participante, em conjunto com a{" "}
          <Link
            href="/privacidade"
            className="font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Política de Privacidade
          </Link>
          .
        </p>

        <div className="mt-10 max-w-prose space-y-12">
          <section aria-labelledby="termo-participacao-titulo" className="space-y-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Parte I · Para participantes mentorandos(as)
              </p>
              <h2
                id="termo-participacao-titulo"
                className="mt-1 text-lg font-semibold tracking-tight"
              >
                {MENTORANDO_TITULO}
              </h2>
            </div>

            <div className="space-y-3 text-base leading-relaxed text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
              <p>
                Pelo presente instrumento, de um lado, o{" "}
                <strong>Instituto Realiza Você</strong>, estabelecido na Rua
                dos Pinheiros n. 706, Casa 6, andar 2, inscrito no CNPJ/ME sob o
                nº 53.034.217/0001-89, denominado simplesmente “Realiza.vc”, e, de
                outro lado, o(a) participante cadastrado(a) no programa,
                doravante denominado(a) simplesmente “MENTORANDO(A)”, resolvem
                formalizar a participação no Programa de Mentoria Social do
                Realiza.vc, mediante as cláusulas e condições a seguir descritas.
              </p>
            </div>

            <div className="space-y-6">
              {CLAUSULAS_MENTORANDO.map(([titulo, paragrafos]) => (
                <section key={titulo}>
                  <h3 className="text-base font-semibold">{titulo}</h3>
                  <div className="mt-2 space-y-3 text-base leading-relaxed text-muted-foreground">
                    {paragrafos.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
              <p className="text-base leading-relaxed text-muted-foreground">
                {FECHO_MENTORANDO}
              </p>
            </div>
          </section>

          <section
            aria-labelledby="termo-voluntario-titulo"
            className="space-y-6 border-t border-border pt-10"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Parte II · Para participantes voluntários(as) e mentores(as)
              </p>
              <h2
                id="termo-voluntario-titulo"
                className="mt-1 text-lg font-semibold tracking-tight"
              >
                {TERMO_TITULO}
              </h2>
            </div>

            <div className="space-y-3 text-base leading-relaxed text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
              <p>
                Pelo presente instrumento particular e na melhor forma de
                direito, de um lado, o <strong>Instituto Realiza Você</strong>,
                estabelecido na Rua dos Pinheiros n. 706 Casa 6 andar 2,
                inscrita no CNPJ/ME sob o nº 53.034.217/0001-89, denominado
                simplesmente Realiza.vc, e, de outro lado, o(a) participante
                voluntário(a) cadastrado(a) na plataforma, doravante denominado(a)
                simplesmente “VOLUNTÁRIO(A)”, resolvem firmar entre si o
                presente Termo de Adesão ao Trabalho Voluntário (“Termo”), que se
                regerá pelas cláusulas seguintes e pelas condições a seguir
                descritas.
              </p>
            </div>

            <div className="space-y-6">
              {CLAUSULAS_TERMO.map(([titulo, paragrafos]) => (
                <section key={titulo}>
                  <h3 className="text-base font-semibold">{titulo}</h3>
                  <div className="mt-2 space-y-3 text-base leading-relaxed text-muted-foreground">
                    {paragrafos.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
              <p className="text-base leading-relaxed text-muted-foreground">
                {FECHO_TERMO}
              </p>
            </div>

            <section className="space-y-3 rounded-xl border border-border bg-muted/30 p-5">
              <h3 className="text-base font-semibold">{ANEXO_I_TITULO}</h3>
              <div className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                {ANEXO_I_PARAGRAFOS.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </section>
          </section>

          <section className="border-t border-border pt-8">
            <h2 className="text-base font-semibold">Contato e dúvidas</h2>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">
              Para esclarecimentos sobre estes Termos de Uso ou sobre a
              participação no Programa de Mentoria Social, escreva para{" "}
              <a
                href="mailto:mentoria@realiza.vc"
                className="font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                mentoria@realiza.vc
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      <div className="border-t border-border py-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6">
        <SiteFooter />
      </div>
    </div>
  );
}
