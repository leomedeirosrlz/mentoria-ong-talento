import type { CSSProperties, ReactNode } from "react";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { ArrowCounterClockwise, ArrowRight, CaretDown } from "@phosphor-icons/react/dist/ssr";
import {
  cronogramaVigente,
  eventoDaSemana,
  eventosDoCronograma,
  passosRealizadosDe,
  resumoSemanaDe,
  rotuloCronograma,
  saudadeDaDupla,
  semanaBounds,
  textoResumoSemana,
  toDateStr,
  totalDaTrilha,
  TRILHA_LABEL,
  type DuplaSaude,
} from "@/lib/ciclo";
import { paraAcompanhar, saudeDoRecorte } from "@/lib/agenda-coordenacao";
import { precisaDeVoce } from "@/lib/sua-semana";
import { PrecisaDeVoce } from "@/components/precisa-de-voce";
import { situacaoDaDupla, SITUACAO_DUPLA_LABEL } from "@/lib/dupla-desfecho";
import { painelTrilhasCoord, type AlertaPedido } from "@/lib/trilhas-coord";
import { pedidosAcionaveis } from "@/lib/solicitacoes-coord";
import { msgsContato } from "@/lib/whatsapp-msgs";
import { lembreteDaDupla } from "@/components/agenda-partes";
import { turmaCurta, turmaLonga } from "@/lib/turma";
import { cn } from "@/lib/utils";
import type { CicloEvento, Comunicado, Cronograma, Dupla, SolicitacaoEspecialista } from "@/lib/types";
import type { Interacao } from "@/lib/interacoes";
import { AvisosSection } from "@/components/avisos-section";
import { CopiarResumoButton } from "@/components/copiar-resumo-button";
import {
  DuplaLinha,
  type PessoaLinha,
  type ProgressoDupla,
  type TomSituacao,
} from "@/components/dupla-linha";
import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import { DuplaLinhaMenu } from "@/components/dupla-linha-menu";
import { SaudePrograma } from "@/components/saude-programa";
import { SetupChecklist } from "@/components/setup-checklist";
import { GuiaAoChegar } from "@/components/guia-liza";
import { SolicitacoesCoordCard } from "@/components/solicitacoes-coord-card";
import { TrilhasCoordPanel } from "@/components/trilhas-coord-panel";
import { BarraSegmentada } from "@/components/viz";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Limite do pedido de especialista parado — o mesmo do painel de trilhas
 *  (TrilhasCoordPanel). Acima disso, o pedido entra em "Precisa de você hoje". */
const LIMITE_PEDIDO_DIAS = 5;

/** Quem pediu apoio, na linguagem da linha (pill "Apoio pedido"). */
const ORIGEM_APOIO: Record<string, string> = {
  mentor: "pedido do mentor",
  mentorado: "pedido do jovem",
  ambos: "pedido do mentor e do jovem",
};

/** Uma linha da fila de exceções já resolvida: o que a DuplaLinha desenha. */
type LinhaDupla = {
  mentor: PessoaLinha;
  mentorado: PessoaLinha;
  situacao: { rotulo: string; tom: TomSituacao };
  apoio: { detalhe: string } | null;
  meta: string | null;
  motivo: string | null;
  progresso: ProgressoDupla;
  acao: ReactNode;
  /** o ⋯ real — o caller decide o conteúdo por papel (as ações de
   *  coordenação não entram no menu do supervisor) */
  menu: ReactNode;
};

/** A fila "Precisa de você hoje": dupla (linha canônica) ou pedido de
 *  especialista parado (linha própria, sem dupla ainda). `rank` é a urgência
 *  — menor sobe. */
type Excecao =
  | {
      tipo: "dupla";
      chave: string;
      rank: number;
      ordem: number;
      duplaId: string;
      fichaNome: string;
      linha: LinhaDupla;
    }
  | { tipo: "pedido"; chave: string; rank: number; alerta: AlertaPedido };

export function DashboardCoordenacao({
  duplas,
  eventos,
  cronogramas = [],
  agora,
  interacoes,
  pessoas = 0,
  supervisor = false,
  avisos = [],
  solicitacoes = [],
  encerramentos = new Set<string>(),
  meuNome,
  termo,
  seletorContexto,
  contextoTurma,
  turmaFoco = null,
}: {
  duplas: Dupla[];
  eventos: CicloEvento[];
  /** Cronogramas (0061) — a faixa "Semana do Nº" ancora no vigente; sem eles
   *  o painel cairia na união de calendários e misturaria turmas. */
  cronogramas?: Cronograma[];
  /** ISO timestamp vindo do server — o mesmo instante pra toda a página. */
  agora: string;
  /** Último contato registrado por dupla (nudge) — alimenta o cap do lembrete. */
  interacoes: Record<string, Interacao>;
  /** profiles + mentorados — primeiro passo do checklist de setup (só coordenação passa). */
  pessoas?: number;
  supervisor?: boolean;
  /** Primeiro nome de quem está logado — assina os lembretes. */
  meuNome?: string;
  /** avisos da coordenação já filtrados por audiência (RLS). */
  avisos?: Comunicado[];
  /** pedidos de especialista visíveis ao papel — só a coordenação monitora. */
  solicitacoes?: SolicitacaoEspecialista[];
  /** dupla_ids com rito de encerramento aberto (concluídas sem decisão). */
  encerramentos?: ReadonlySet<string>;
  /** faixa do termo de adesão e destaques — entra no topo absoluto, acima da saudação. */
  termo?: ReactNode;
  /** Contexto de turma (REALIZA-73): o seletor vai no header, à direita do
   *  h1; `contextoTurma` é a faixa "Mostrando: …" + o hub de turmas entre
   *  o header e a Situação; `turmaFoco` é o label em foco (null = todas) —
   *  a página já entrega `duplas`/`cronogramas` recortadas, e o painel usa
   *  o label só pra escrever o contexto nos links que gera (?turma=). */
  seletorContexto?: ReactNode;
  contextoTurma?: ReactNode;
  turmaFoco?: string | null;
}) {
  const hoje = new Date(agora);
  // um resumo por cronograma ATIVO que tem encontro — com duas turmas, uma
  // faixa só misturaria os dois calendários nos dois sentidos (spec F1).
  const ativos = cronogramas.filter((c) => c.status === "ativo");
  const alvosResumo: (Cronograma | null)[] = ativos.length
    ? ativos
    : cronogramas.length
      ? [cronogramaVigente(cronogramas, hoje)]
      : [null];
  const resumos = alvosResumo.flatMap((c) => {
    const evento = eventoDaSemana(
      c ? eventosDoCronograma(eventos, c.id) : eventos,
      hoje
    );
    if (!evento) return [];
    const resumo = resumoSemanaDe(duplas, evento, semanaBounds(hoje));
    return resumo ? [{ cronograma: c, resumo }] : [];
  });
  const multiplos = resumos.length > 1;

  // a mesma contagem de /duplas e da agenda: nenhum número é contado aqui
  const situacao = saudeDoRecorte(duplas, eventos, hoje);

  // o pedido parado é o mesmo cálculo do painel de trilhas (lib)
  const alertas =
    !supervisor && solicitacoes.length
      ? painelTrilhasCoord({
          duplas,
          solicitacoes,
          hoje,
          limiteDiasAlerta: LIMITE_PEDIDO_DIAS,
        })
      : null;

  // "O que precisa de você" (520): a fila plano+recesso — uma linha por
  // dupla com o motivo na frente; o recorte já é o que a query entregou
  // (coordenação tudo, auxiliar o escopo dele)
  const precisaVoce = precisaDeVoce({
    duplas,
    eventos,
    hoje: toDateStr(hoje),
  });

  const precisa = montarPrecisa({
    duplas,
    eventos,
    hoje,
    interacoes,
    encerramentos,
    alertas: alertas?.alertas ?? [],
    meuNome,
    // o ⋯ leva as ações de coordenação só pra coordenação — supervisor não
    // tem ação sobrando, o ⋯ decorativo mantém o visual (tela compartilhada)
    menuDa: (d) =>
      supervisor ? null : (
        <DuplaLinhaMenu
          dupla={d}
          editar
          formulario
          remanejar
          encerrar={
            d.trilha === "especialista" &&
            !d.encerrada_em &&
            (d.status === "ativa" || d.status === "pausada")
          }
        />
      ),
  });

  const emRisco = duplas
    .map((d) => ({ dupla: d, saude: saudadeDaDupla(d, eventos, hoje) }))
    .filter(({ dupla, saude }) => dupla.status === "ativa" && saude.semaforo === "risco")
    .map(
      ({ dupla, saude }) =>
        `${primeiroNome(dupla.mentor.nome_social || dupla.mentor.nome)} & ${primeiroNome(dupla.mentorado.nome_social || dupla.mentorado.nome)} (${motivoCurto(saude)})`
    );

  // mesmo helper do card: o contador é o length da lista que ele renderiza
  const pedidosAbertos = pedidosAcionaveis(solicitacoes).length;

  return (
    <div className="space-y-6">
      {termo}
      <GuiaAoChegar
        guia="equipe-inicio"
        fatos={{ papel: supervisor ? "supervisor" : "coordenacao" }}
      />

      {/* saudação, igual à home do mentor — o seletor de contexto de
          turma encosta à direita quando a página manda (multi-turma) */}
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {meuNome ? `Olá, ${meuNome}` : "Visão geral"}
        </h1>
        {seletorContexto}
      </header>

      {contextoTurma}

      {!supervisor && (
        <SetupChecklist
          pessoas={pessoas}
          duplas={duplas.length}
          encontros={duplas.reduce((n, d) => n + d.encontros.length, 0)}
          registros={duplas.reduce((n, d) => n + d.encontros.filter((e) => e.registro).length, 0)}
        />
      )}

      {/* situação das duplas: a régua do programa, a mesma de /duplas —
          cada fatia com chip lá é atalho pra lista já filtrada (?recorte=) */}
      <div className="animate-enter rounded-xl bg-card px-4 py-4 shadow-[var(--shadow-border)] sm:px-5">
        {/* com turma em foco os atalhos pousam na /duplas já com ela —
            a URL carrega o contexto (?turma=<label> é recorte lá) */}
        <Suspense fallback={<Skeleton className="h-16 w-full" />}>
          <SaudePrograma
            saude={situacao}
            linkBase={
              turmaFoco
                ? `/duplas?turma=${encodeURIComponent(turmaFoco)}`
                : "/duplas"
            }
          />
        </Suspense>
      </div>

      <div
        className={cn(
          "grid gap-6",
          "lg:grid-cols-[minmax(0,1fr)_minmax(300px,340px)] lg:items-start lg:gap-8"
        )}
      >
        <div className="min-w-0 space-y-6">
          {duplas.length === 0 ? (
            <Card mobileFlat="section" data-guia="equipe-vazio">
              <CardContent className="py-10 text-center">
                <span aria-hidden className="mx-auto inline-flex">
                  <span className="size-8 rounded-full bg-[var(--brand-lime)] ring-2 ring-card" />
                  <span className="-ml-2.5 size-8 rounded-full bg-[var(--role-mentorado)] ring-2 ring-card" />
                </span>
                <p className="mt-3 font-medium text-foreground">
                  {turmaFoco
                    ? "Nenhuma dupla nesta turma ainda."
                    : supervisor
                      ? "Nenhuma dupla atribuída a você ainda."
                      : "Nenhuma dupla ativa ainda."}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {supervisor && !turmaFoco ? (
                    "Quando a coordenação atribuir duplas, elas aparecem aqui."
                  ) : (
                    <>
                      <Link href="/pessoas" className="underline underline-offset-2">
                        Cadastre pessoas
                      </Link>{" "}
                      e{" "}
                      <Link href="/duplas" className="underline underline-offset-2">
                        monte as duplas
                      </Link>{" "}
                      do programa.
                    </>
                  )}
                </p>
              </CardContent>
            </Card>
          ) : (
            <section
              data-guia="equipe-precisa"
              aria-labelledby="precisa-titulo"
              className="@container space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id="precisa-titulo" className="text-base font-semibold">
                  Precisa de você hoje
                </h2>
                {precisa.length > 5 && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {precisa.length} no total
                  </span>
                )}
              </div>

              {precisa.length === 0 ? (
                <p className="rounded-xl border border-[var(--destaque-borda)] bg-[var(--destaque-suave)] px-4 py-3 text-sm text-foreground">
                  Nenhuma dupla precisa de você hoje.
                </p>
              ) : (
                <>
                  <ul className={FILA_CLS}>
                    {precisa.slice(0, 5).map((e, i) => (
                      <ItemFila key={e.chave} e={e} i={i} />
                    ))}
                  </ul>
                  {/* o resto da MESMA fila, aqui mesmo — /duplas é outra
                      lista (sem os pedidos parados, outro recorte) */}
                  {precisa.length > 5 && (
                    <details className="group/fila">
                      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md px-1 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
                        Ver mais {precisa.length - 5}
                        <CaretDown
                          aria-hidden
                          className="size-3.5 transition-transform group-open/fila:rotate-180"
                        />
                      </summary>
                      <ul className={cn(FILA_CLS, "mt-2")}>
                        {precisa.slice(5).map((e, i) => (
                          <ItemFila key={e.chave} e={e} i={i} />
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
            </section>
          )}

          {/* "O que precisa de você" (520): plano e recesso pedindo
              atenção — motivo antes do rótulo, saída na ficha */}
          <PrecisaDeVoce itens={precisaVoce.itens} total={precisaVoce.total} />

          {/* esta semana: uma linha por turma — o fechamento do encontro com
              a barra fina. "registraram" conta quem entregou o registro */}
          <section aria-labelledby="semana-titulo" className="space-y-3">
            <h2 id="semana-titulo" className="text-base font-semibold">
              Esta semana
            </h2>
            {resumos.length === 0 ? (
              <Card mobileFlat="section">
                <CardContent className="text-sm text-muted-foreground sm:px-5">
                  Nenhum encontro previsto para esta semana.
                </CardContent>
              </Card>
            ) : (
              <ul className="space-y-4 sm:space-y-3">
                {resumos.map(({ cronograma, resumo }, i) => {
                  // "sem encontro" desconta quem repôs outro encontro na mesma semana
                  const semEncontro = resumo.naoAconteceram - resumo.reposicao;
                  const rotuloTurma = cronograma ? turmaLonga(cronograma.turma) : "Programa";
                  return (
                    <li key={cronograma?.id ?? "todos"}>
                      <Card
                        mobileFlat="section"
                        style={{ "--i": Math.min(i, 10) } as CSSProperties}
                        className="animate-enter"
                      >
                        <CardContent className="sm:px-5">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                            <p className="min-w-0 text-sm">
                              <span className="font-semibold">{rotuloTurma}</span>
                              <span className="text-muted-foreground">
                                {" "}· encontro {resumo.evento.numero} ·{" "}
                              </span>
                              <span className="font-semibold tabular-nums">
                                {resumo.comRegistro} de {resumo.total}
                              </span>{" "}
                              <span className="text-muted-foreground">registraram</span>
                            </p>
                            <div className="flex items-center gap-1">
                              <Link
                                href={`/registros?encontro=${resumo.evento.numero}${
                                  // ?turma= do /registros é cronograma_id — o
                                  // resumo já é por cronograma, então o link
                                  // sempre desambigua o encontro N (duas turmas
                                  // podem ter o mesmo número)
                                  cronograma ? `&turma=${cronograma.id}` : ""
                                }`}
                                prefetch={false}
                                className={cn(
                                  buttonVariants({ variant: "link", size: "sm" }),
                                  "group"
                                )}
                              >
                                Ver registros
                                <ArrowRight
                                  aria-hidden
                                  className="transition-transform group-hover:translate-x-0.5"
                                />
                              </Link>
                              <span className="[&_button]:min-h-11 md:pointer-fine:[&_button]:min-h-8">
                                <CopiarResumoButton
                                  texto={textoResumoSemana(
                                    resumo,
                                    emRisco,
                                    multiplos && cronograma ? rotuloCronograma(cronograma) : undefined
                                  )}
                                />
                              </span>
                            </div>
                          </div>
                          <BarraSegmentada
                            altura="sm"
                            legenda
                            segmentos={[
                              { valor: resumo.comRegistro, rotulo: "com registro", cls: "bg-[var(--ok)]" },
                              { valor: resumo.aguardandoRegistro, rotulo: "aguardando registro", cls: "bg-[var(--warn)]" },
                              { valor: resumo.reposicao, rotulo: "em reposição", cls: "bg-[var(--brand-lime)]" },
                              { valor: semEncontro, rotulo: "sem encontro", cls: "bg-muted-foreground/40" },
                            ]}
                            denominador={resumo.total}
                            ariaLabel={`${resumo.comRegistro} com registro, ${resumo.aguardandoRegistro} aguardando registro, ${resumo.reposicao} em reposição, ${semEncontro} sem encontro`}
                            className="mt-2.5"
                          />
                          {resumo.reposicao > 0 && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <ArrowCounterClockwise size={12} aria-hidden />
                              {resumo.reposicao} em reposição:{" "}
                              {resumo.reposicao === 1
                                ? "encontro de outra semana feito nesta."
                                : "encontros de outras semanas feitos nesta."}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-2">
          <AvisosSection avisos={avisos} souCoord={!supervisor} />

          {/* pedidos de especialista e trilhas: só a coordenação monitora.
              Recolhidos com contador; o pedido parado aponta pra cá */}
          {!supervisor && (
            <Recolhido id="pedidos-especialista" titulo="Pedidos de especialista" contagem={pedidosAbertos}>
              <SolicitacoesCoordCard solicitacoes={solicitacoes} />
            </Recolhido>
          )}
          {!supervisor && (
            <Recolhido id="trilhas-especialista" titulo="Trilhas de especialista" contagem={alertas?.kpis.trilhasAtivas ?? 0}>
              <TrilhasCoordPanel duplas={duplas} solicitacoes={solicitacoes} hoje={hoje} />
            </Recolhido>
          )}

          {/* supervisão removida (REALIZA-313) */}
        </aside>
      </div>
    </div>
  );
}

/** Bloco recolhido da home: título com contador, seta no toque. Sem superfície
 *  própria, pra não virar card dentro de card — o conteúdo traz o seu. */
function Recolhido({
  id,
  titulo,
  contagem,
  children,
}: {
  id: string;
  titulo: string;
  contagem: number;
  children: ReactNode;
}) {
  return (
    <details id={id} className="group scroll-mt-20">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg py-2 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <h2 className="text-base font-semibold">
          {titulo}{" "}
          <span className="text-sm font-normal tabular-nums text-muted-foreground">({contagem})</span>
        </h2>
        <CaretDown
          size={14}
          aria-hidden
          className="ms-auto shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

/** Pedido de especialista parado — linha própria (não é dupla ainda). A ação
 *  leva ao bloco de pedidos da própria home, que abre pelo fragmento. */
const FILA_CLS =
  "space-y-2 @4xl:space-y-0 @4xl:divide-y @4xl:divide-border/60 @4xl:overflow-hidden @4xl:rounded-xl @4xl:bg-card @4xl:shadow-[var(--shadow-border)]";

/** Um item da fila "Precisa de você hoje": dupla ou pedido parado. */
function ItemFila({ e, i }: { e: Excecao; i: number }) {
  return (
    <li data-guia={e.tipo === "dupla" ? "equipe-dupla" : undefined}>
      {e.tipo === "dupla" ? (
        <DuplaLinha
          {...e.linha}
          fichaHref={`/duplas/${e.duplaId}`}
          fichaNome={e.fichaNome}
          i={i}
        />
      ) : (
        <PedidoParadoLinha alerta={e.alerta} i={i} />
      )}
    </li>
  );
}

function PedidoParadoLinha({ alerta, i }: { alerta: AlertaPedido; i: number }) {
  const onde =
    alerta.onde === "expirada" ? "com horário expirado" : "no mural";
  return (
    <div
      style={{ "--i": Math.min(i, 10) } as CSSProperties}
      className="animate-enter flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card p-3 @4xl:rounded-none @4xl:border-0 @4xl:bg-transparent @4xl:px-5 @4xl:py-3"
    >
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--warn-border)] bg-[var(--warn-bg)] px-2.5 py-1 text-[11px] font-semibold leading-none text-[var(--warn-text)]">
        Pedido parado
      </span>
      <div className="min-w-0 basis-full @4xl:basis-auto @4xl:flex-1">
        <p className="text-sm font-semibold leading-snug">
          {alerta.jovemNome}
          {alerta.turma ? ` · ${turmaCurta(alerta.turma)}` : ""}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {alerta.demanda ? corta(alerta.demanda) : "Sem demanda descrita"} · {alerta.diasParado}{" "}
          {alerta.diasParado === 1 ? "dia" : "dias"} {onde} (limite de {LIMITE_PEDIDO_DIAS} dias)
        </p>
      </div>
      <Link
        href="#pedidos-especialista"
        prefetch={false}
        className={cn(
          buttonVariants({ variant: "link", size: "sm" }),
          "ml-auto"
        )}
      >
        Ver pedido
      </Link>
    </div>
  );
}

/** A fila "Precisa de você hoje": junta as exceções de todas as fontes numa
 *  lista só, na ordem de urgência. Regra de dupla é a da fila de acompanhamento
 *  (`paraAcompanhar`); o pedido parado é o `painelTrilhasCoord`. Nada disso é
 *  recalculado aqui — a tela só escolhe a ação de cada linha.
 *
 *  Urgência (menor sobe):
 *    0 apoio aberto (do jovem ou do mentor)
 *    1 em risco com ação pendente
 *    2 pedido de especialista parado há mais do limite
 *    3 em atenção com ação pendente
 *    4 rito de encerramento para concluir na ficha */
function montarPrecisa({
  duplas,
  eventos,
  hoje,
  interacoes,
  encerramentos,
  alertas,
  meuNome,
  menuDa,
}: {
  duplas: Dupla[];
  eventos: CicloEvento[];
  hoje: Date;
  interacoes: Record<string, Interacao>;
  encerramentos: ReadonlySet<string>;
  alertas: AlertaPedido[];
  meuNome?: string;
  /** o ⋯ da linha — montado pelo caller, que conhece o papel */
  menuDa: (d: Dupla) => ReactNode;
}): Excecao[] {
  const acompanhar = paraAcompanhar(duplas, eventos, interacoes, hoje, encerramentos);
  const itemPorDupla = new Map(acompanhar.map((it) => [it.duplaId, it]));
  const ordemFila = new Map(acompanhar.map((it, n) => [it.duplaId, n]));
  const out: Excecao[] = [];

  for (const d of duplas) {
    const saude: DuplaSaude = saudadeDaDupla(d, eventos, hoje);
    const item = itemPorDupla.get(d.id);
    const pedeApoio = saude.apoio.aberto;
    const encerra = item?.motivos.includes("encerramento") ?? false;
    const pedeAcao = item != null && saude.semaforo !== "ok";
    if (!pedeApoio && !encerra && !pedeAcao) continue;

    const rank = pedeApoio ? 0 : encerra ? 4 : saude.semaforo === "risco" ? 1 : 3;
    const total = totalDaTrilha(d.trilha, eventosDoCronograma(eventos, d.cronograma_id));
    const realizados = passosRealizadosDe(d);
    const progresso: ProgressoDupla = {
      total,
      realizados,
      sessao: d.trilha === "especialista",
      esperado: d.status === "ativa" && !encerra ? saude.esperado : null,
      legenda: encerra
        ? "jornada fechada"
        : d.status === "pausada"
          ? "em pausa"
          : `esperado ${saude.esperado}`,
    };

    const lembrete = item ? lembreteDoItem(d, item, eventos, meuNome, hoje) : null;
    const nomeJovem = d.mentorado.nome_social || d.mentorado.nome;

    const acao: ReactNode = pedeApoio ? (
      <Link href="/chamados" data-guia="equipe-apoio" className={BOTAO_ACAO}>
        Abrir apoio
      </Link>
    ) : encerra ? (
      <Link href={`/duplas/${d.id}`} className={BOTAO_ACAO}>
        Concluir rito
      </Link>
    ) : item && lembrete ? (
      // a mesma régua de lembrete da fila: o caso decisório é registro >
      // limbo > atraso > sem agendamento, e o cap de 48h vem do server. O wrapper
      // leva o alvo a 44px no celular sem mexer no botão compartilhado
      <div className="[&_button]:min-h-11 md:pointer-fine:[&_button]:min-h-8">
        <DuplaWaAcao
          duplaId={d.id}
          destNome={d.mentor?.nome_social || d.mentor?.nome || "mentor"}
          telefone={d.mentor?.whatsapp ?? null}
          mensagem={lembrete.corpo}
          destinatarios={{
            // a pendência é do mentor; o jovem recebe o check-in neutro —
            // nunca a cobrança operacional
            padrao: "mentor",
            mentor: {
              nome: d.mentor?.nome_social || d.mentor?.nome || "mentor",
              telefone: d.mentor?.whatsapp ?? null,
              mensagem: lembrete.corpo,
            },
            mentorado: {
              nome: nomeJovem,
              telefone: d.mentorado?.whatsapp ?? null,
              mensagem:
                msgsContato({
                  eu: meuNome,
                  mentorNome: primeiroNome(
                    d.mentor?.nome_social || d.mentor?.nome || "mentor"
                  ),
                  mentoradoNome: nomeJovem,
                }).mentorado ?? "",
            },
          }}
          nudge={{
            destino: "mentor",
            titulo: lembrete.titulo,
            href: lembrete.href ?? `/duplas/${d.id}`,
            bloqueadoAte: item.bloqueadoAte,
          }}
        />
      </div>
    ) : null;

    const meta = [
      turmaLonga(d.turma),
      d.trilha === "especialista" ? TRILHA_LABEL[d.trilha] : null,
      item?.bloqueadoAte ? "lembrete enviado, aguardando a dupla" : null,
    ]
      .filter(Boolean)
      .join(" · ");

    out.push({
      tipo: "dupla",
      chave: `d-${d.id}`,
      rank,
      ordem: ordemFila.get(d.id) ?? Number.MAX_SAFE_INTEGER,
      duplaId: d.id,
      fichaNome: primeiroNome(d.mentorado.nome_social || d.mentorado.nome),
      linha: {
        mentor: pessoaLinha(d.mentor),
        mentorado: pessoaLinha(d.mentorado),
        situacao: situacaoLinha(d, saude),
        apoio: pedeApoio ? { detalhe: ORIGEM_APOIO[saude.apoio.origem ?? "mentor"] } : null,
        meta: meta || null,
        motivo: item ? item.contextoPartes.join(" · ") : saude.motivo,
        progresso,
        acao,
        menu: menuDa(d),
      },
    });
  }

  for (const a of alertas) {
    out.push({ tipo: "pedido", chave: `p-${a.solicitacaoId}`, rank: 2, alerta: a });
  }

  return out.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.tipo === "pedido" && b.tipo === "pedido") return b.alerta.diasParado - a.alerta.diasParado;
    if (a.tipo === "dupla" && b.tipo === "dupla") return a.ordem - b.ordem;
    return 0;
  });
}

/** Texto do lembrete da linha — o mesmo caso decisório da agenda. */
function lembreteDoItem(
  d: Dupla,
  item: ItemFila,
  eventos: CicloEvento[],
  meuNome: string | undefined,
  hoje: Date
): { titulo: string; corpo: string; href?: string } {
  const caso = item.motivos.includes("registro_pendente")
    ? "registro_pendente"
    : item.motivos.includes("limbo")
      ? "limbo"
      : item.motivos.includes("atraso")
        ? "atraso"
        : "sem_data";
  return lembreteDaDupla(d, caso, eventos, meuNome, hoje);
}

type ItemFila = ReturnType<typeof paraAcompanhar>[number];

/** Linha da ficha-resumo: fechadas leem a situação canônica
 *  (dupla-desfecho); as ativas leem o semáforo. */
function situacaoLinha(d: Dupla, saude: DuplaSaude): { rotulo: string; tom: TomSituacao } {
  if (d.status !== "ativa")
    return { rotulo: SITUACAO_DUPLA_LABEL[situacaoDaDupla(d)], tom: "pausa" };
  if (saude.semaforo === "risco") return { rotulo: "Em risco", tom: "risco" };
  if (saude.semaforo === "atencao") return { rotulo: "Atenção", tom: "atencao" };
  return { rotulo: "Em dia", tom: "neutro" };
}

function pessoaLinha(p: {
  id: string;
  nome: string;
  nome_social?: string | null;
  avatar_path?: string | null;
  gravatar_url?: string | null;
}): PessoaLinha {
  return {
    id: p.id,
    nome: p.nome,
    nome_social: p.nome_social ?? null,
    avatar_path: p.avatar_path ?? null,
    gravatar_url: p.gravatar_url ?? null,
  };
}

const BOTAO_ACAO =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted md:pointer-fine:min-h-8 md:px-2.5 md:text-xs";

/** Versão curta do motivo — usada na linha "Em risco" do resumo copiável. */
function motivoCurto(s: DuplaSaude): string {
  const risco = s.sinais.find((x) => x.tom === "risco");
  if (!risco) return s.motivo;
  if (risco.tipo === "atraso") return `${s.esperado - s.feitos} atrasos`;
  return "avaliação baixa + dificuldade";
}

function corta(texto: string, max = 110): string {
  return texto.length > max ? `${texto.slice(0, max).trimEnd()}…` : texto;
}

function primeiroNome(nome: string) {
  return nome.split(" ")[0];
}

