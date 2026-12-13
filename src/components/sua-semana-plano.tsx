import type { ReactNode } from "react";
import Link from "next/link";
import { CaretDown, CaretRight } from "@phosphor-icons/react/dist/ssr";
import {
  PillPlano,
  QuadradosCombinado,
  fraseDoCombinado,
} from "@/components/plano-em-dia-pecas";
import { buttonVariants } from "@/components/ui/button";
import type { SemanaPlano } from "@/lib/sua-semana";
import { cn } from "@/lib/utils";

/** O bloco do combinado dentro da "Sua semana" (REALIZA-520) — extensão
 *  do hero do jovem e da seção do card do mentor, NUNCA superfície
 *  própria: nas duas casas ele entra depois do conteúdo da seção, com
 *  divisória. A frase, a pill e os quadrados são os mesmos da ficha —
 *  a home não inventa outra leitura do plano. */
export function SuaSemanaPlano({
  semana,
  perspectiva,
  outro,
  quem,
  combinadoHref,
  confirmarHref,
  responderHref,
  contestar,
  materiais,
  acaoSecundaria = false,
  superficie = "embutida",
}: {
  semana: SemanaPlano;
  perspectiva: "mentor" | "jovem";
  /** primeiro nome de quem está do outro lado da dupla */
  outro: string;
  /** autoria do plano já resolvida — "Ricardo", "você", "a equipe" */
  quem: string;
  /** "Ver o combinado": /jovem/agenda#plano ou /duplas/[id]#plano-em-dia */
  combinadoHref: string;
  /** onde o passo pendente se confirma (ficha do mentor #acordos); sem
   *  passo pendente ou sem gesto aqui, null — o jovem confirma na agenda */
  confirmarHref?: string | null;
  /** onde o "Ver e responder" abre o aceite/contestação; no jovem é a
   *  agenda (#plano), no mentor a ficha (#acordos) */
  responderHref?: string | null;
  /** "Não serve pra mim" — botão client que o caller passa quando a
   *  janela de contestação está aberta (semana.contestavel) */
  contestar?: ReactNode;
  /** roteiro/materiais do próximo passo — disclosure em linha; vazio
   *  esconde o detalhe (sem promessa vazia) */
  materiais?: { href: string; titulo: string }[];
  /** quando já existe um CTA primário preenchido na mesma dobra (ex.: Abrir a
   *  chamada na Home do Jovem ou Registrar/Remarcar na Home do Mentor), rebaixa
   *  os botões do plano para outline — um único botão verde-lima por dobra. */
  acaoSecundaria?: boolean;
  /** "embutida" (padrão, dentro do card do mentor) ou "faixa" (faixa própria
   *  fora da caixa amarela do encontro na Home do Jovem — Proposta C). */
  superficie?: "embutida" | "faixa";
}) {
  const f = fraseDoCombinado(semana.resumo, perspectiva, outro);
  const proximoPasso = semana.resumo.proximo;
  // o disclosure cobre o passo que vem agora: o encontro agendado quando
  // é do plano, senão o primeiro pendente
  const numeroDoDisclosure = semana.vinculo ?? proximoPasso?.numero ?? null;
  const faixa = superficie === "faixa";
  const contagemResumo = `${semana.resumo.feitos} de ${semana.resumo.total} feitos`;

  return (
    <div
      data-slot={faixa ? "semana-plano-faixa" : "semana-plano"}
      className={cn(
        "space-y-3",
        faixa
          ? "border-t border-border/70 pt-4"
          : "mt-4 border-t border-foreground/10 pt-4"
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-2 gap-y-1.5",
          faixa && "justify-between"
        )}
      >
        <PillPlano tom={f.tom}>{f.pill}</PillPlano>
        {faixa ? (
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">
            {contagemResumo}
          </span>
        ) : (
          semana.ritmo && (
            <span className="text-xs text-muted-foreground">{semana.ritmo}</span>
          )
        )}
      </div>

      {/* o vínculo é o que distingue "um encontro" de "um passo do
          combinado" — só quando o próximo é passo do plano */}
      {semana.vinculo != null && (
        <p className={cn("text-sm font-medium", faixa && "hidden sm:block")}>
          O {semana.vinculo}º encontro é passo do plano com {quem}.
        </p>
      )}

      <p className="text-sm leading-snug text-pretty">
        {f.texto}
        {faixa && semana.ritmo && (
          <span className="text-muted-foreground"> ({semana.ritmo})</span>
        )}
      </p>

      <QuadradosCombinado resumo={semana.resumo} ocultarRotulo={faixa} />

      <div className="flex flex-wrap items-center gap-2">
        {f.cta === "Ver e responder" ? (
          // proposta esperando o MEU aceite: o primário vai direto pro
          // responder — o #acordos da ficha (mentor) ou o #plano da
          // agenda (jovem), nunca "Confirmar data" antes do combinado
          // valer
          <Link
            href={responderHref ?? confirmarHref ?? combinadoHref}
            className={cn(
              buttonVariants({ size: "sm" }),
              "group min-h-11 md:pointer-fine:min-h-8",
              faixa && "flex-1 sm:flex-none"
            )}
          >
            {f.cta}
            <CaretRight
              aria-hidden
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        ) : (
          <>
            {semana.estado === "ativo" && confirmarHref && proximoPasso && (
              <Link
                href={confirmarHref}
                className={cn(
                  buttonVariants({
                    variant: acaoSecundaria ? "outline" : "default",
                    size: "sm",
                  }),
                  "min-h-11 md:pointer-fine:min-h-8"
                )}
              >
                Confirmar data
              </Link>
            )}
            <Link
              href={combinadoHref}
              className={cn(
                buttonVariants({
                  variant:
                    acaoSecundaria ||
                    (semana.estado === "ativo" && confirmarHref && proximoPasso)
                      ? "outline"
                      : "default",
                  size: "sm",
                }),
                "group min-h-11 md:pointer-fine:min-h-8",
                faixa && "flex-1 bg-card sm:flex-none"
              )}
            >
              Ver o plano
              <CaretRight
                aria-hidden
                className="transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </>
        )}
        {contestar}
      </div>

      {numeroDoDisclosure != null && materiais != null && materiais.length > 0 && (
        <details className="group/mat">
          <summary
            className={cn(
              "inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden",
              faixa && "text-muted-foreground hover:text-foreground"
            )}
          >
            Roteiro e materiais do {numeroDoDisclosure}º encontro
            <CaretDown
              aria-hidden
              className="size-3.5 transition-transform group-open/mat:rotate-180"
            />
          </summary>
          <ul className="mt-1.5 space-y-1 text-sm">
            {materiais.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  className="inline-flex min-h-11 items-center gap-1 rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
                >
                  {m.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
