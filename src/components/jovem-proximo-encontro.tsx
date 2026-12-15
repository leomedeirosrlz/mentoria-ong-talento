import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowSquareOut, PencilSimple, VideoCamera } from "@phosphor-icons/react/dist/ssr";
import { EditarLinkDialog } from "@/components/editar-link-dialog";
import { JovemAgendarDialog } from "@/components/jovem-agendar-dialog";
import { JovemAgendarSugestao } from "@/components/jovem-agendar-sugestao";
import type { SugestoesEncontro } from "@/lib/sugestoes-encontro-server";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  formatDiaHora,
  formatDiaMes,
  formatDiaSemana,
  linkSeguro,
  podeEntrarAgora,
  toDateStr,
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
  const eHoje =
    proximo?.data_hora != null &&
    toDateStr(new Date(proximo.data_hora)) === hoje;

  const cabecalho = { style: { "--i": 0 } as CSSProperties };

  if (proximo) {
    const quando = quandoCurto(proximo.data_hora!, eHoje);
    const remarcado = proximo.status === "remarcado" ? " · remarcado" : "";
    return (
      <Casca
        {...cabecalho}
        titulo={sessao ? "Sua próxima sessão" : "Seu próximo encontro"}
        plano={plano}
      >
        <p className="mt-1.5 text-xl font-semibold tracking-tight text-balance">
          {rotulo ?? (sessao ? `Sessão ${proximo.numero}` : `${proximo.numero}º encontro`)}
        </p>
        <p className="mt-1 text-sm">
          {quando}
          {remarcado}
          {adiantado && (
            <span className="font-medium text-muted-foreground">
              {" · "}adiantado
            </span>
          )}
        </p>
        <Acoes>
          {/* QW5: "Entrar" preenchido na janela da chamada (30 min antes →
              2 h depois). Fora dela ou quando uma pendência crítica segura o
              destaque da dobra, o botão desce para outline sem sumir. */}
          {link && podeEntrarAgora(proximo.data_hora, agora) ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({
                  variant: acaoPrincipal ? "default" : "outline",
                  size: "lg",
                }),
                !acaoPrincipal && "bg-background",
                "h-12 w-full sm:h-10 sm:w-auto"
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
              className={cn(
                buttonVariants({
                  variant: acaoPrincipal ? "default" : "outline",
                  size: "lg",
                }),
                !acaoPrincipal && "bg-background",
                "h-12 w-full sm:h-10 sm:w-auto"
              )}
            >
              <VideoCamera size={18} aria-hidden />
              Abrir a chamada
              <ArrowSquareOut size={16} aria-hidden />
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          ) : (
            <Link
              href={`/jovem/agenda#encontro-${proximo.id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-12 w-full bg-background sm:h-10 sm:w-auto"
              )}
            >
              Ver na agenda
            </Link>
          )}
          {linkEditavel && (
            <EditarLinkDialog
              encontroId={proximo.id}
              linkAtual={proximo.link}
              trigger={
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-background/80 min-h-11 w-full sm:w-auto md:pointer-fine:min-h-9"
                >
                  <PencilSimple size={15} aria-hidden />
                  {proximo.link ? "Trocar link da chamada" : "Adicionar link da chamada"}
                </Button>
              }
            />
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
                className={cn(
                  "w-full sm:w-auto",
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
    <Casca {...cabecalho} titulo="Seu próximo encontro">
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
  titulo,
  style,
  plano,
  children,
}: {
  titulo: string;
  style: CSSProperties;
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
        data-slot="proximo-encontro-card"
        className="rounded-xl border border-[var(--destaque-borda)] bg-[var(--destaque-suave)] p-4 text-foreground sm:p-6"
      >
        <h2
          id="proximo-titulo"
          className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground sm:text-xs"
        >
          {titulo}
        </h2>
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

/** "hoje, 19h" no dia; "terça, 27/10, 19h" nos demais. Hora cheia sem minutos. */
function quandoCurto(iso: string, eHoje: boolean): string {
  const hora =
    formatDiaHora(iso)
      .split("às ")[1]
      ?.trim()
      .replace(/:00$/, "h")
      .replace(":", "h") ?? "";
  if (eHoje) return `hoje, ${hora}`;
  const dia = formatDiaSemana(iso).replace("-feira", "");
  return [dia, formatDiaMes(iso).slice(0, 5), hora].filter(Boolean).join(", ");
}
