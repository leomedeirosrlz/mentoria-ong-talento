import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  LinkSimple,
  VideoCamera,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import { EditarLinkDialog } from "@/components/editar-link-dialog";
import { ProximoEncontroMenu } from "@/components/jovem-proximo-encontro-menu";
import { JovemAgendarDialog } from "@/components/jovem-agendar-dialog";
import { JovemAgendarSugestao } from "@/components/jovem-agendar-sugestao";
import type { SugestoesEncontro } from "@/lib/sugestoes-encontro-server";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  diffDias,
  formatDiaHora,
  formatDiaSemanaHora,
  linkSeguro,
  nivelTemporalSessao,
  sessaoEmAndamento,
  toDateStr,
  type NivelTemporalSessao,
} from "@/lib/ciclo";
import type { JovemEncontro } from "@/lib/queries-jovem";
import { cn } from "@/lib/utils";

/** Hero "Seu próximo encontro" da home do jovem: o encontro que motivou abrir
 *  o app, com uma única ação conforme o estado. A ação preenchida (lima) é a
 *  única da primeira dobra; o resto é secundário. Os fluxos (chamada, agenda,
 *  agendar) são os que já existem em /jovem/agenda. */
export function ProximoEncontro({
  proximo,
  adiantado = false,
  rotulo,
  sessao = false,
  hoje,
  agora,
  acaoPrincipal = true,
  agendar,
  linkEditavel,
  emCurso,
  concluida,
  primeiroNome,
  plano,
}: {
  /** Próximo encontro agendado/remarcado com data futura ou em andamento; null = nenhum. */
  proximo: JovemEncontro | null;
  /** A data cruzou o número (QA 25/11): o encontro foi marcado antes de
   *  um passo menor ainda pendente — a tag explica a ordem. */
  adiantado?: boolean;
  /** "6º encontro com Ricardo" ou "Sessão 3 com Sofia", montado na página. */
  rotulo: string | null;
  /** O próximo é sessão de especialista (ou a única trilha viva é a esp) —
   *  o título e o vazio falam "sessão", não "encontro". */
  sessao?: boolean;
  /** "YYYY-MM-DD" no fuso do programa. */
  hoje: string;
  /** Instante de referência opcional (SSR/testes) para avaliar a janela. */
  agora?: number | Date;
  /** Se true (padrão), o CTA principal deste card fica preenchido (lima);
   *  se false, desce para outline quando a 1ª dobra prioriza uma pendência. */
  acaoPrincipal?: boolean;
  /** DPP ativa com um nº livre: o cartão sugere o dia/hora (481); sem
   *  sugestão viável, cai no formulário antigo. */
  agendar: {
    duplaId: string;
    numero: number;
    numeros: number[];
    comQuem: string;
    sugestoes: SugestoesEncontro | null;
  } | null;
  /** Encontro agendado ou remarcado de dupla ativa pode trocar o link. */
  linkEditavel: boolean;
  /** Dupla em curso (ativa ou pausada). */
  emCurso: boolean;
  /** Jornada DPP concluída. */
  concluida: boolean;
  primeiroNome: string;
  /** "Sua semana" (520): o combinado como extensão do hero — a página
   *  monta o SuaSemanaPlano e ele entra no mesmo cartão, depois das
   *  ações. Nunca um segundo hero. */
  plano?: React.ReactNode;
}) {
  const link = proximo ? linkSeguro(proximo.link) : null;
  const nivel: NivelTemporalSessao | null = proximo
    ? nivelTemporalSessao(proximo.data_hora, agora)
    : null;
  const diffDia =
    proximo?.data_hora != null
      ? diffDias(toDateStr(new Date(proximo.data_hora)), hoje)
      : null;

  const cabecalho = { style: { "--i": 0 } as CSSProperties };

  if (proximo) {
    const quando = quandoCurto(proximo.data_hora!, diffDia);
    const remarcado = proximo.status === "remarcado" ? " · remarcado" : "";
    const janelaAberta = nivel === "janela_aberta";
    const iminente = janelaAberta || nivel === "em_breve";
    const riscoLink = !link && iminente;
    const riscoLinkEditavel = riscoLink && linkEditavel;
    const estadoJanela = janelaAberta
      ? sessaoEmAndamento(proximo.data_hora, agora)
        ? " · em andamento"
        : " · começa em breve"
      : "";
    const tituloCard = tituloProximo(sessao, nivel, diffDia);
    const agendaHref = `/jovem/agenda#encontro-${proximo.id}`;

    return (
      <Casca
        {...cabecalho}
        titulo={tituloCard}
        destaqueJanela={janelaAberta}
        acaoTopo={
          <ProximoEncontroMenu
            encontroId={proximo.id}
            linkAtual={proximo.link}
            linkEditavel={linkEditavel && !riscoLinkEditavel}
            agendaHref={link || riscoLinkEditavel ? agendaHref : null}
          />
        }
        plano={plano}
      >
        <p className="mt-1.5 text-xl font-semibold tracking-tight text-balance">
          {rotulo ?? (sessao ? `Sessão ${proximo.numero}` : `${proximo.numero}º encontro`)}
        </p>
        <p className="mt-1 text-sm">
          {quando}
          {estadoJanela && (
            <span className="font-medium text-foreground">{estadoJanela}</span>
          )}
          {remarcado}
          {adiantado && (
            <span className="font-medium text-muted-foreground">
              {" · "}adiantado
            </span>
          )}
        </p>
        {riscoLink && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-[var(--warn-text)]">
            <WarningCircle size={16} weight="fill" className="shrink-0" aria-hidden />
            Sem link da chamada ainda.
          </p>
        )}
        <Acoes>
          {/* QW5 + 3 níveis temporais: "Entrar" na janela (-30 min → +2 h),
              "Abrir" em <=24h ou distante, e "Adicionar link" promovido como
              único CTA visível quando falta link a <=24h (sem segundo botão). */}
          {link && janelaAberta ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              data-telemetry-alvo="jovem-cta-proximo:janela_aberta"
              className={cn(
                buttonVariants({
                  variant: acaoPrincipal ? "default" : "outline",
                  size: "lg",
                }),
                !acaoPrincipal && "bg-background",
                "h-12 w-full sm:w-auto md:pointer-fine:h-10"
              )}
            >
              <VideoCamera size={18} aria-hidden />
              Entrar na chamada
              <ArrowSquareOut size={16} aria-hidden />
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          ) : link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              data-telemetry-alvo={
                nivel === "em_breve"
                  ? "jovem-cta-proximo:em_breve"
                  : "jovem-cta-proximo:distante"
              }
              className={cn(
                buttonVariants({
                  variant: acaoPrincipal ? "default" : "outline",
                  size: "lg",
                }),
                !acaoPrincipal && "bg-background",
                "h-12 w-full sm:w-auto md:pointer-fine:h-10"
              )}
            >
              <VideoCamera size={18} aria-hidden />
              Abrir a chamada
              <ArrowSquareOut size={16} aria-hidden />
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          ) : riscoLinkEditavel ? (
            <EditarLinkDialog
              encontroId={proximo.id}
              linkAtual={proximo.link}
              trigger={
                <Button
                  type="button"
                  variant={acaoPrincipal ? "default" : "outline"}
                  size="lg"
                  data-telemetry-alvo="jovem-cta-proximo:sem_link_urgente"
                  className={cn(
                    !acaoPrincipal && "bg-background",
                    "h-12 w-full sm:w-auto md:pointer-fine:h-10"
                  )}
                >
                  <LinkSimple size={18} aria-hidden />
                  Adicionar link da chamada
                </Button>
              }
            />
          ) : (
            <Link
              href={agendaHref}
              data-telemetry-alvo="jovem-cta-proximo:agenda"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-12 w-full bg-background sm:w-auto md:pointer-fine:h-10"
              )}
            >
              Ver na agenda
            </Link>
          )}
        </Acoes>
      </Casca>
    );
  }

  if (concluida) {
    return (
      <Casca {...cabecalho} titulo="Sua jornada">
        <p className="mt-2 text-xl font-semibold tracking-tight">
          Jornada concluída
        </p>
        <p className="mt-1 text-sm">
          Parabéns, {primeiroNome}! Você chegou ao fim do ciclo.
        </p>
      </Casca>
    );
  }

  if (agendar) {
    // o cartão da 481 substitui o formulário vazio: a recomendação concreta
    // confirma num toque e "Escolher outro dia" abre o seletor
    if (agendar.sugestoes?.principal) {
      return (
        <JovemAgendarSugestao
          duplaId={agendar.duplaId}
          numero={agendar.numero}
          numeros={agendar.numeros}
          comQuem={agendar.comQuem}
          sugestoes={agendar.sugestoes}
          titulo="Seu próximo encontro"
          plano={plano}
          variant={acaoPrincipal ? "default" : "outline"}
        />
      );
    }
    return (
      <Casca {...cabecalho} titulo="Seu próximo encontro" plano={plano}>
        <p className="mt-2 text-xl font-semibold tracking-tight text-balance">
          O {agendar.numero}º encontro ainda não tem data
        </p>
        <p className="mt-1 text-sm">Escolham juntos o dia e a hora.</p>
        <Acoes>
          <JovemAgendarDialog
            duplaId={agendar.duplaId}
            numero={agendar.numero}
            atual={null}
            trigger={
              <Button
                variant={acaoPrincipal ? "default" : "outline"}
                size="lg"
                data-guia="jovem-agendar"
                data-telemetry-alvo="jovem-cta-proximo:agendar"
                className={cn(
                  "h-12 w-full sm:w-auto md:pointer-fine:h-10",
                  !acaoPrincipal && "bg-background"
                )}
              >
                Agendar o {agendar.numero}º encontro
              </Button>
            }
          />
        </Acoes>
      </Casca>
    );
  }

  if (emCurso) {
    return (
      <Casca
        {...cabecalho}
        titulo={sessao ? "Sua próxima sessão" : "Seu próximo encontro"}
        plano={plano}
      >
        <p className="mt-2 text-xl font-semibold tracking-tight text-balance">
          {sessao ? "Nenhuma sessão marcada" : "Nenhum encontro marcado"}
        </p>
        <p className="mt-1 text-sm">
          Combinem a próxima data juntos ou pelo WhatsApp.
        </p>
        <Acoes>
          <Link
            href="/jovem/agenda"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "w-full bg-background sm:w-auto"
            )}
          >
            Ver na agenda
          </Link>
        </Acoes>
      </Casca>
    );
  }

  return (
    <Casca {...cabecalho} guia="jovem-sem-dupla" titulo="Seu próximo encontro">
      <p className="mt-2 text-xl font-semibold tracking-tight text-balance">
        Sua mentoria começa em breve
      </p>
      <p className="mt-1 text-sm">
        Quando a sua dupla estiver formada, o próximo encontro aparece aqui.
      </p>
    </Casca>
  );
}

function Casca({
  guia = "jovem-proximo",
  titulo,
  style,
  acaoTopo,
  destaqueJanela = false,
  plano,
  children,
}: {
  /** âncora do guia da Liza */
  guia?: string;
  titulo: string;
  style: CSSProperties;
  acaoTopo?: React.ReactNode;
  /** Borda mais viva na janela da chamada (-30 min..+2 h), sem trocar de lugar. */
  destaqueJanela?: boolean;
  /** o combinado (520 / Proposta C): faixa própria logo abaixo da caixa do
   *  próximo encontro, dentro da mesma seção mas fora do card amarelo */
  plano?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="proximo-titulo"
      style={style}
      className="animate-enter space-y-5"
    >
      <div
        data-guia={guia}
        data-slot="proximo-encontro-card"
        className={cn(
          "rounded-xl border bg-[var(--destaque-suave)] p-4 text-foreground sm:p-6",
          destaqueJanela
            ? "border-[var(--destaque)]"
            : "border-[var(--destaque-borda)]"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <h2
            id="proximo-titulo"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground sm:text-xs"
          >
            {titulo}
          </h2>
          {acaoTopo}
        </div>
        {children}
      </div>
      {plano}
    </section>
  );
}

function Acoes({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {children}
    </div>
  );
}

function tituloProximo(
  sessao: boolean,
  nivel: NivelTemporalSessao | null,
  diffDia: number | null
): string {
  if (nivel === "janela_aberta") {
    return sessao ? "Sessão agora" : "Encontro agora";
  }
  if (nivel === "em_breve") {
    if (diffDia === 0) return sessao ? "Sessão hoje" : "Encontro hoje";
    if (diffDia === 1) return sessao ? "Sessão amanhã" : "Encontro amanhã";
  }
  return sessao ? "Sua próxima sessão" : "Seu próximo encontro";
}

/** "hoje, 19h" no dia; "amanhã, 10h" no dia seguinte; nos demais, a data
 *  longa das outras telas. */
function quandoCurto(iso: string, diffDia: number | null): string {
  const hora =
    formatDiaHora(iso)
      .split("às ")[1]
      ?.trim()
      .replace(/:00$/, "h")
      .replace(":", "h") ?? "";
  if (diffDia === 0) return `hoje, ${hora}`;
  if (diffDia === 1) return `amanhã, ${hora}`;
  return formatDiaSemanaHora(iso);
}
