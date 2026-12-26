import type { ReactNode } from "react";
import Link from "next/link";
import { BookOpen, CaretDown, CaretRight } from "@phosphor-icons/react/dist/ssr";
import {
  PillPlano,
  QuadradosCombinado,
  fraseDoCombinado,
} from "@/components/plano-em-dia-pecas";
import { diaCurto } from "@/lib/plano-combinado";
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
  const mentor = perspectiva === "mentor";
  // o card do mentor já mostra o encontro marcado: pedir "o próximo" do
  // mesmo número sem dizer isso lê como contradição
  // confirmar um passo que já tem encontro marcado MUDA o dia dele
  // (plano_aplicar_passo): dizer antes, e não empurrar como ação principal
  const jaMarcado = mentor && semana.vinculo != null && semana.vinculo === proximoPasso?.numero;
  const texto =
    mentor && f.cta === "Confirmar data" && proximoPasso
      ? jaMarcado
        ? `Ele já está marcado, mas o plano sugere ${diaCurto(proximoPasso.data)}. Se confirmar essa data, o encontro muda de dia.`
        : `Falta confirmar a data do ${proximoPasso.numero}º encontro no plano. Sugestão: ${diaCurto(proximoPasso.data)}.`
      : f.texto;
  const mostraConfirmar =
    f.cta !== "Ver e responder" &&
    semana.estado === "ativo" &&
    Boolean(confirmarHref && proximoPasso);

  return (
    <div
      data-slot={faixa ? "semana-plano-faixa" : "semana-plano"}
      className={cn(
        "space-y-3",
        // no card do mentor o bloco já mora atrás de uma linha própria
        mentor
          ? "pt-1"
          : faixa
            ? "border-t border-border/70 pt-4"
            : "mt-4 border-t border-foreground/10 pt-4"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <PillPlano tom={f.tom}>{f.pill}</PillPlano>
        <span className="text-xs font-semibold tabular-nums text-muted-foreground">
          {contagemResumo}
        </span>
      </div>

      {/* o vínculo é o que distingue "um encontro" de "um passo do
          combinado" — só quando o próximo é passo do plano */}
      {semana.vinculo != null && (
        <p className={cn("text-sm font-medium", faixa && !mentor && "hidden sm:block")}>
          O {semana.vinculo}º encontro faz parte do plano que {quem} combinou.
        </p>
      )}

      <p className="text-sm leading-snug text-pretty">
        {texto}
        {semana.ritmo && (
          <span className="text-muted-foreground">
            {mentor ? ` O ritmo é de ${semana.ritmo}.` : ` (${semana.ritmo})`}
          </span>
        )}
      </p>

      {/* no card do mentor a contagem acima já diz tudo; a barra pedia legenda */}
      {!mentor && <QuadradosCombinado resumo={semana.resumo} ocultarRotulo />}

      <div className="flex flex-wrap items-center gap-2">
        {f.cta === "Ver e responder" ? (
          // proposta esperando o MEU aceite: o primário vai direto pro
          // responder — o #acordos da ficha (mentor) ou o #plano da
          // agenda (jovem), nunca "Confirmar data" antes do combinado
          // valer
          <Link
            href={responderHref ?? confirmarHref ?? combinadoHref}
            className={cn(
              buttonVariants({
                variant: mentor && acaoSecundaria ? "outline" : "default",
                size: "lg",
              }),
              "group",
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
            {mostraConfirmar && (
              <Link
                href={confirmarHref!}
                className={buttonVariants({
                  variant: acaoSecundaria || jaMarcado ? "outline" : "default",
                  size: "lg",
                })}
              >
                Confirmar data
              </Link>
            )}
            <Link
              href={combinadoHref}
              className={cn(
                buttonVariants({
                  variant: mostraConfirmar
                    ? mentor
                      ? "ghost"
                      : "outline"
                    : acaoSecundaria
                      ? "outline"
                      : "default",
                  size: "lg",
                }),
                "group",
                faixa && "flex-1 sm:flex-none"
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
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <BookOpen aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              Roteiro e materiais do {numeroDoDisclosure}º encontro
            </span>
            <CaretDown
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open/mat:rotate-180"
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
