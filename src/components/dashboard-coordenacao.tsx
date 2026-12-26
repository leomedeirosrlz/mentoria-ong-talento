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
  totalDaTrilha,
  TRILHA_LABEL,
  type DuplaSaude,
} from "@/lib/ciclo";
import { saudeDoRecorte } from "@/lib/agenda-coordenacao";
import {
  APOIO_SEM_DONO,
  montarFila,
  planosForaDaFila,
  type ItemDaFila,
  type LinhaFila,
} from "@/lib/fila-coordenacao";
import { PrecisaDeVoce } from "@/components/precisa-de-voce";
import { situacaoDaDupla, SITUACAO_DUPLA_LABEL } from "@/lib/dupla-desfecho";
import { painelTrilhasCoord, type AlertaPedido } from "@/lib/trilhas-coord";
import { pedidosAcionaveis } from "@/lib/solicitacoes-coord";
import { msgsContato } from "@/lib/whatsapp-msgs";
import { lembreteDaDupla } from "@/components/agenda-partes";
import { turmaCurta, turmaLonga } from "@/lib/turma";
import { cn } from "@/lib/utils";
import type { CicloEvento, Comunicado, Cronograma, Dupla, SolicitacaoEspecialista } from "@/lib/types";
import type { ChamadoDeApoio, Interacao } from "@/lib/interacoes";
import { AvisosSection } from "@/components/avisos-section";
import { CopiarResumoButton } from "@/components/copiar-resumo-button";
import {
  DuplaLinha,
  type PessoaLinha,
  type TomSituacao,
} from "@/components/dupla-linha";
import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import { DuplaLinhaMenu } from "@/components/dupla-linha-menu";
import { SaudePrograma } from "@/components/saude-programa";
import { Mais } from "@/components/ui/mais";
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

export function DashboardCoordenacao({
  duplas,
  eventos,
  cronogramas = [],
  agora,
  interacoes,
  contatos,
  chamados,
  pessoas = 0,
  supervisor = false,
  avisos = [],
  solicitacoes = [],
  encerramentos = new Set<string>(),
  meuNome,
  termo,
  seletorContexto,
  contextoTurma,
  turmas,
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
  /** Último contato de qualquer tipo por dupla: o que a linha conta que já foi feito. */
  contatos?: Record<string, Interacao>;
  /** Chamados de apoio abertos: dizem quem está com o pedido. */
  chamados?: ChamadoDeApoio[];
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
   *  h1; `contextoTurma` é a faixa "Mostrando: …" acima da situação e
   *  `turmas` o hub, ao lado da fila; `turmaFoco` é o label em foco (null =
   *  todas): a página já entrega `duplas`/`cronogramas` recortadas, e o
   *  painel usa o label só pra escrever o contexto nos links (?turma=). */
  seletorContexto?: ReactNode;
  contextoTurma?: ReactNode;
  turmas?: ReactNode;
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

  const fila = montarFila({
    duplas,
    eventos,
    hoje,
    nudges: interacoes,
    contatos,
    chamados,
    encerramentos,
    alertas: alertas?.alertas ?? [],
  });
  const planos = planosForaDaFila(fila, duplas, eventos, hoje);
  const desenho: DesenhoLinha = {
    eventos,
    hoje,
    meuNome,
    // o ⋯ leva as ações de coordenação só pra coordenação — supervisor não
    // tem ação sobrando, o ⋯ decorativo mantém o visual (tela compartilhada)
    menuDa: (d) => {
      // pedido que partiu do jovem pode ser sobre o mentor: fala com o jovem
      const origem = saudadeDaDupla(d, eventos, hoje).apoio;
      const contato =
        origem.aberto && origem.origem !== "mentor" ? d.mentorado : d.mentor;
      return (
        <DuplaLinhaMenu
          dupla={d}
          contato={{
            nome: contato.nome_social ?? contato.nome,
            whatsapp: contato.whatsapp,
          }}
          editar={!supervisor}
          formulario={!supervisor}
          remanejar={!supervisor}
          encerrar={
            !supervisor &&
            d.trilha === "especialista" &&
            !d.encerrada_em &&
            (d.status === "ativa" || d.status === "pausada")
          }
        />
      );
    },
  };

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

      {/* a saudação não é a resposta da tela: fica pequena */}
      <header
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
          !seletorContexto && "max-sm:sr-only"
        )}
      >
        <h1 className="text-sm text-muted-foreground max-sm:sr-only">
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

      {/* a mesma régua de /duplas: cada número é atalho pra lista já filtrada.
          Com turma em foco a URL leva o contexto junto */}
      <Suspense fallback={<Skeleton className="h-24 w-full" />}>
        <SaudePrograma
          className="animate-enter"
          saude={situacao}
          linkBase={turmaFoco ? `/duplas?turma=${encodeURIComponent(turmaFoco)}` : "/duplas"}
        />
      </Suspense>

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
                <h2 id="precisa-titulo" className="text-lg font-semibold tracking-tight">
                  Precisa de você hoje
                </h2>
                {fila.length > 5 && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {fila.length} no total, apoio pedido e risco primeiro
                  </span>
                )}
              </div>

              {fila.length === 0 ? (
                <p className="rounded-xl border border-[var(--destaque-borda)] bg-[var(--destaque-suave)] px-4 py-3 text-sm text-foreground">
                  Nenhuma dupla precisa de você hoje.
                </p>
              ) : (
                <>
                  <ul className={FILA_CLS}>
                    {fila.slice(0, 5).map((e, i) => (
                      <ItemFila key={e.chave} e={e} i={i} desenho={desenho} />
                    ))}
                  </ul>
                  {/* o resto da MESMA fila, aqui mesmo — /duplas é outra
                      lista (sem os pedidos parados, outro recorte) */}
                  {fila.length > 5 && (
                    <details className="group/fila">
                      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md px-1 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
                        Ver mais {fila.length - 5}
                        <CaretDown
                          aria-hidden
                          className="size-3.5 transition-transform group-open/fila:rotate-180"
                        />
                      </summary>
                      <ul className={cn(FILA_CLS, "mt-2")}>
                        {fila.slice(5).map((e, i) => (
                          <ItemFila key={e.chave} e={e} i={i} desenho={desenho} />
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}
            </section>
          )}

          {/* plano e recesso de quem não está na fila acima (520) */}
          <PrecisaDeVoce itens={planos.itens} total={planos.total} />

          {/* esta semana: o fechamento do encontro por turma, recolhido;
              "registraram" conta quem entregou o registro */}
          <Mais
            rotulo="Esta semana"
            resumo={
              resumos.length
                ? `${resumos.reduce((n, r) => n + r.resumo.comRegistro, 0)} de ${resumos.reduce((n, r) => n + r.resumo.total, 0)} registraram`
                : "sem encontro"
            }
          >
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
          </Mais>
        </div>

        <aside className="min-w-0 space-y-2">
          {turmas}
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

/** O que a linha precisa além da regra (`lib/fila-coordenacao`). */
type DesenhoLinha = {
  eventos: CicloEvento[];
  hoje: Date;
  meuNome?: string;
  /** o ⋯ da linha — montado pelo caller, que conhece o papel */
  menuDa: (d: Dupla) => ReactNode;
};

/** Um item da fila "Precisa de você hoje": dupla ou pedido parado. */
function ItemFila({ e, i, desenho }: { e: ItemDaFila; i: number; desenho: DesenhoLinha }) {
  return (
    <li data-guia={e.tipo === "dupla" ? "equipe-dupla" : undefined}>
      {e.tipo === "dupla" ? (
        <LinhaDaDupla linha={e} i={i} {...desenho} />
      ) : (
        <PedidoParadoLinha alerta={e.alerta} i={i} />
      )}
    </li>
  );
}

function LinhaDaDupla({
  linha,
  i,
  eventos,
  hoje,
  meuNome,
  menuDa,
}: { linha: LinhaFila; i: number } & DesenhoLinha) {
  const { dupla: d, saude, acao, avisos, link } = linha;
  const encerra = acao.tipo === "rito";
  // é o que põe a linha no topo: fica escrito ao lado do pedido, não na memória
  const semDono = linha.memoria.includes(APOIO_SEM_DONO);
  const memoria = linha.memoria.filter((t) => t !== APOIO_SEM_DONO);
  return (
    <DuplaLinha
      mentor={pessoaLinha(d.mentor)}
      mentorado={pessoaLinha(d.mentorado)}
      situacao={situacaoLinha(d, saude)}
      apoio={
        acao.tipo === "apoio"
          ? { detalhe: ORIGEM_APOIO[saude.apoio.origem ?? "mentor"], semDono }
          : null
      }
      // uma linha de apoio por vez: com aviso ou link, a memória abre no toque
      meta={avisos.length || link ? null : memoria.join(" · ") || null}
      mais={avisos.length || link ? memoria : undefined}
      // o "+N motivos" não promete contato: ele só abre junto
      rotuloMais={linha.motivo.includes(" · ") ? "" : "último contato"}
      dica={[turmaLonga(d.turma), d.trilha === "especialista" ? TRILHA_LABEL[d.trilha] : null]
        .filter(Boolean)
        .join(" · ")}
      motivo={linha.motivo}
      progresso={{
        total: totalDaTrilha(d.trilha, eventosDoCronograma(eventos, d.cronograma_id)),
        realizados: passosRealizadosDe(d),
        sessao: d.trilha === "especialista",
        esperado: d.status === "ativa" && !encerra ? saude.esperado : null,
        legenda: encerra
          ? "jornada fechada"
          : d.status === "pausada"
            ? "em pausa"
            : `esperado ${saude.esperado}`,
      }}
      nota={
        avisos.length || link ? (
          <>
            {avisos.map((t) => (
              <span key={t} className="text-xs">
                {t}
              </span>
            ))}
            {link && (
              // z-20: o link esticado do card cobre a linha inteira
              <Link
                href={link.href}
                prefetch={false}
                className={cn(
                  buttonVariants({ variant: "link", size: "sm" }),
                  "relative z-20 h-auto min-h-11 whitespace-normal px-0 text-left md:pointer-fine:min-h-8"
                )}
              >
                {link.rotulo}
              </Link>
            )}
          </>
        ) : undefined
      }
      acao={<AcaoDaLinha linha={linha} eventos={eventos} hoje={hoje} meuNome={meuNome} />}
      menu={menuDa(d)}
      fichaHref={`/duplas/${d.id}`}
      fichaNome={primeiroNome(d.mentorado.nome_social || d.mentorado.nome)}
      i={i}
    />
  );
}

function AcaoDaLinha({
  linha: { dupla: d, acao },
  eventos,
  hoje,
  meuNome,
}: { linha: LinhaFila } & Omit<DesenhoLinha, "menuDa">) {
  if (acao.tipo === "apoio")
    return (
      <Link href={acao.href} data-guia="equipe-apoio" className={BOTAO_ACAO}>
        Ver apoio
      </Link>
    );
  if (acao.tipo === "rito" || acao.tipo === "ficha")
    return (
      <Link href={`/duplas/${d.id}`} className={BOTAO_ACAO}>
        {acao.tipo === "rito" ? "Concluir rito" : "Ver ficha"}
      </Link>
    );

  const lembrete = lembreteDaDupla(d, acao.caso, eventos, meuNome, hoje);
  const nomeMentor = d.mentor?.nome_social || d.mentor?.nome || "mentor";
  const nomeJovem = d.mentorado.nome_social || d.mentorado.nome;
  return (
    <DuplaWaAcao
      duplaId={d.id}
      destNome={nomeMentor}
      telefone={d.mentor?.whatsapp ?? null}
      mensagem={lembrete.corpo}
      destinatarios={{
        // a pendência é do mentor; o jovem recebe o check-in neutro —
        // nunca a cobrança operacional
        padrao: "mentor",
        mentor: {
          nome: nomeMentor,
          telefone: d.mentor?.whatsapp ?? null,
          mensagem: lembrete.corpo,
        },
        mentorado: {
          nome: nomeJovem,
          telefone: d.mentorado?.whatsapp ?? null,
          mensagem:
            msgsContato({
              eu: meuNome,
              mentorNome: primeiroNome(nomeMentor),
              mentoradoNome: nomeJovem,
            }).mentorado ?? "",
        },
      }}
      nudge={{
        destino: "mentor",
        titulo: lembrete.titulo,
        href: lembrete.href ?? `/duplas/${d.id}`,
        bloqueadoAte: acao.bloqueadoAte,
      }}
    />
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

const BOTAO_ACAO = cn(
  buttonVariants({ variant: "outline", size: "sm" }),
  "min-h-11 md:pointer-fine:min-h-8"
);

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

