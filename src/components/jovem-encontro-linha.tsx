import { CaretDown, VideoCamera } from "@phosphor-icons/react/dist/ssr";
import { buttonVariants } from "@/components/ui/button";
import {
  VerAvaliacaoButton,
  type AvaliacaoFeita,
} from "@/components/jovem-avaliacoes";
import { EncontroLinhaAcoes } from "@/components/jovem-encontro-acoes-menu";
import type { SeletorSugestoes } from "@/components/seletor-dia-hora";
import { Estrelas } from "@/components/estrelas";
import {
  formatDiaHora,
  formatDiaSemanaHora,
  linkSeguro,
  maxEncontros,
  podeEntrarAgora,
} from "@/lib/ciclo";
import type { JovemEncontro } from "@/lib/queries-jovem";
import { cn } from "@/lib/utils";

const STATUS = {
  agendado: { rotulo: "Agendado", cls: "text-muted-foreground" },
  remarcado: { rotulo: "Remarcado", cls: "text-[var(--warn-text)]" },
  realizado: { rotulo: "Aconteceu", cls: "text-[var(--ok-text)]" },
  nao_aconteceu: { rotulo: "Não aconteceu", cls: "text-muted-foreground" },
  cancelado: { rotulo: "Cancelado", cls: "text-muted-foreground" },
} as const;

/** Uma linha da agenda do jovem — status + o gesto honesto pra cada fase:
 *  Entrar na janela da chamada, remarcar/desmarcar no futuro, corrigir o
 *  retroativo que ele mesmo criou. O agendado vencido com dupla ativa
 *  recebe o mesmo trio da seção "Precisa de você" (507: o badge passivo
 *  parecia ação morta) — fora dela não sobra gesto que a RPC aceitaria,
 *  então a pergunta do badge segue valendo como status. */
export function EncontroLinha({
  e,
  futuro = false,
  aval,
  agora,
  duplaAtiva = false,
  trilha = "dpp",
  rotulo,
  nota,
  meId,
  temMedia,
  adiantado = false,
  sugestoes = null,
  destaque = false,
}: {
  e: JovemEncontro;
  futuro?: boolean;
  /** A avaliação que já saiu — as estrelas quietas abrem "Ver resposta".
   *  A pendente não entra: pedir avaliação é da lista "Precisa de você"
   *  (REALIZA-493), sem duplicar o gesto na linha. */
  aval?: AvaliacaoFeita | null;
  /** ms do render da página — o "futuro" do gesto é o da listagem, não o do
   *  clique; a RPC reavalia o instante real de qualquer jeito */
  agora: number;
  /** A RPC de agendar/não-aconteceu exige dupla ativa; desmarcar não checa,
   *  mas um gesto numa dupla encerrada seria ruído — os botões seguem ela. */
  duplaAtiva?: boolean;
  /** agendar_encontro_mentorado é DPP-only (0072): na trilha de especialista
   *  quem marca é o especialista — o botão de remarcar não renderiza pra não
   *   prometer um gesto que a RPC recusaria. Desmarcar/"não aconteceu" valem
   *  em qualquer trilha e seguem aparecendo. */
  trilha?: string;
  /** rótulo canônico da linha — "Sessão N com Fulana" na trilha de
   *  especialista (passo do guia, nunca a tentativa), "Nº encontro" no DPP.
   *  Distinção DPP×esp na listagem mista (0097). */
  rotulo: string;
  /** linha extra de contexto ("a sessão rolou em…") — a tentativa falha de
   *  trilha esp que a remarcação cobriu não lê como buraco no histórico. */
  nota?: string | null;
  /** profile do jovem logado — casa com created_by pra liberar Corrigir/
   *  Desfazer no retroativo criado por ele (0207). */
  meId?: string | null;
  /** a dupla já tem o lote da média (≥3 respostas) — a copy do toggle no
   *  detalhe da avaliação não promete média que não existe (027/FR-003). */
  temMedia?: boolean;
  /** A data cruzou o número (QA 25/11): o encontro foi marcado antes de
   *  um passo menor ainda pendente — a tag explica a ordem na lista.
   *  Só DPP: sessão de especialista não tem fila de cronograma. */
  adiantado?: boolean;
  /** Pacote do motor — vai pro remarcar do DPP (chips de dia/hora). Só a
   *  dupla DPP ativa tem pacote; as demais linhas recebem null. */
  sugestoes?: SeletorSugestoes | null;
  /** O próximo encontro da agenda: dia e hora respondem a tela. */
  destaque?: boolean;
}) {
  const st = STATUS[e.status];
  const quando = e.status === "realizado" && e.realizado_em ? e.realizado_em : e.data_hora;
  // "agendado" com o horário vencido não é mais um plano — é uma pendência.
  // Com a dupla viva o trio da seção do topo mora no EncontroLinhaAcoes
  // (507); sem ela fica a pergunta do badge, como status
  const passadoSemDesfecho =
    (e.status === "agendado" || e.status === "remarcado") &&
    e.data_hora != null &&
    new Date(e.data_hora).getTime() <= agora;
  // o próximo encontro mostra a chamada como botão; fora do destaque ela é
  // item do ⋯, e dentro da janela o próprio EncontroLinhaAcoes mostra "Entrar"
  const chamada =
    destaque && !podeEntrarAgora(e.data_hora, agora) ? linkSeguro(e.link) : null;
  // no passo final o jovem não confirma: sem esta linha sobraria só o ⋯
  const esperaRegistro =
    passadoSemDesfecho &&
    duplaAtiva &&
    e.numero >= maxEncontros(trilha === "especialista" ? "especialista" : "dpp");
  const status =
    passadoSemDesfecho && !duplaAtiva ? (
      <span className="text-[var(--warn-text)]">Aconteceu?</span>
    ) : passadoSemDesfecho ? null : (
      <span className={st.cls}>{st.rotulo}</span>
    );

  return (
    <div
      id={`encontro-${e.id}`}
      className={cn(
        "relative flex scroll-mt-24 flex-wrap items-start gap-x-3 gap-y-1.5 ps-4 sm:ps-5 sm:pe-5",
        destaque ? "bg-[var(--destaque-suave)] py-4 pe-4" : "py-3 pe-20"
      )}
    >
      <div className="min-w-0 flex-1 basis-48">
        <p
          className={cn(
            "font-semibold first-letter:uppercase",
            destaque
              ? "text-[1.75rem] leading-tight tracking-tight text-balance sm:text-[2rem]"
              : "text-sm"
          )}
        >
          {!quando
            ? "Data a combinar"
            : destaque
              ? formatDiaSemanaHora(quando)
              : formatDiaHora(quando)}
        </p>
        <p className={cn("text-sm", destaque ? "mt-1.5" : "mt-0.5")}>
          {rotulo}
          {adiantado && trilha !== "especialista" && (
            <span className="ms-1.5 text-xs text-muted-foreground">
              · adiantado
            </span>
          )}
        </p>
        {status && <p className="mt-0.5 text-xs">{status}</p>}
        {nota && (
          <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>
        )}
        {esperaRegistro && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {trilha === "especialista"
              ? "Quem confirma esta sessão é seu especialista, no registro."
              : "Quem confirma o último encontro é seu mentor, no registro."}
          </p>
        )}
        {e.motivo_reagendamento && (
          <details className="group/motivo text-xs text-muted-foreground">
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-md underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
              Por que mudou
              <CaretDown
                size={12}
                aria-hidden
                className="transition-transform group-open/motivo:rotate-180"
              />
            </summary>
            <p className="pb-1">{e.motivo_reagendamento}</p>
          </details>
        )}
      </div>
      {/* no celular o ⋯ fica ancorado no canto superior direito do card,
          ao lado das estrelas da avaliação (mesma leitura do ⋯ do card de
          dupla); em sm+ a fileira volta pro fim da linha, alinhada ao
          texto */}
      <div
        className={cn(
          "flex items-center gap-1 sm:static sm:order-none sm:ml-auto sm:gap-2",
          destaque ? "w-full sm:w-auto" : "absolute right-3 top-2"
        )}
      >
        {chamada && (
          <a
            href={chamada}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ size: "lg" }),
              "h-12 flex-1 sm:flex-none md:pointer-fine:h-10"
            )}
          >
            <VideoCamera size={18} aria-hidden />
            Abrir a chamada
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        )}
        {aval && (
          <VerAvaliacaoButton
            quiet
            avaliacao={aval}
            temMedia={temMedia ?? true}
            label={<Estrelas n={aval.estrelas} size={13} />}
          />
        )}
        {/* 530: uma decisiva à vista + ⋯ — EncontroLinhaAcoes carrega as
            mesmas réguas dos botões que a fileira tinha soltos (janela do
            Entrar, DPP-only do remarcar/editar link, trio do vencido,
            retroativo dele). Sem gesto rende nada e sobra o status */}
        <EncontroLinhaAcoes
          e={e}
          agora={agora}
          duplaAtiva={duplaAtiva}
          trilha={trilha}
          meId={meId}
          futuro={futuro}
          sugestoes={sugestoes}
          rotulo={rotulo}
          temMedia={temMedia}
        />
      </div>
    </div>
  );
}
