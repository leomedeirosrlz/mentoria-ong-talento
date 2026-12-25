import Link from "next/link";
import { Check, Clock, Eye, LockSimple, Warning } from "@phosphor-icons/react/dist/ssr";
import { EnviarInstrumentoLote } from "@/components/enviar-instrumento-lote";
import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import {
  InstrumentoEmblema,
  type InstrumentoChave,
} from "@/components/instrumento-icone";
import { BadgeEstado } from "@/components/instrumento-estado";
import {
  MentoradoSeletor,
  type FichaMentor,
} from "@/components/mentorado-seletor";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { FormularioSistema } from "@/lib/forms/schema";
import type { InstrumentoDupla } from "@/lib/forms/queries";
import {
  agrupaPorTurma,
  elegiveisLote,
  entregasDoMomento,
  ESTACAO_CHAVES,
  ESTACOES,
  estadoDeEntregas,
  liberaCopia,
  resolveLinhasPainel,
  SISTEMA_DA_ESTACAO,
  type EstacaoChave,
  type EstacaoPainelEstado,
  type LinhaResolvida,
  type PainelJornadaLinha,
} from "@/lib/jornada";
import { lembreteBloqueadoAte } from "@/lib/ciclo";
import { autoria } from "@/lib/whatsapp-msgs";
import type { Interacao } from "@/lib/interacoes";
import { turmaCurta } from "@/lib/turma";
import type { CicloEvento } from "@/lib/types";
import { cn } from "@/lib/utils";

// Aba "Instrumentos" de /materiais: a régua oficial da jornada DPP — os 7
// instrumentos da régua + a avaliação por terceiros (0103), que voltou a
// morar na plataforma e ganhou o 9º card: fora da régua de formulários
// (sem estacao/sistemaForm) o detalhe fica na ficha — o card linka a ficha
// e o mentor lê a contagem de respostas da dupla em foco (449/463).
// Pra staff cada
// card resume a coorte em 3 estados (responderam · aguardando · atrasados)
// e a lista abaixo é a única fila de ação: jovem com instrumento fora do
// prazo do guia, lembrado direto (o link já está na jornada dele, emitido
// sozinho — 0099). O estado fino por dupla (link enviado, expirado…) mora
// na ficha. Coord envia em lote e abre as respostas; o mentor vê o
// catálogo com o atalho pra ficha.

type Papel = "coordenacao" | "supervisor" | "mentor";

export type CardSpec = {
  chave: InstrumentoChave;
  titulo: string;
  descricao: string;
  /** chips do momento do guia (ex.: "1º encontro"). */
  chips: string[];
  /** estação da régua quando o card é um dos 7 — ativa estado/lote. */
  estacao?: EstacaoChave;
  /** formulario.sistema pra "Ver respostas" — avaliacao_encontro e
   *  terceiros não têm página de respostas (o detalhe é por dupla). */
  sistemaForm?: FormularioSistema;
};

/** Os 8 cards da régua — a mesma lista ancora a página por instrumento
 *  /materiais/instrumentos/[chave] (REALIZA-331): o seletor do topo usa
 *  esta ordem e a chave vira o segmento da rota. */
export const CARDS: CardSpec[] = [
  {
    chave: "roda_inicial",
    titulo: ESTACOES.roda_inicial.titulo,
    descricao:
      "Satisfação 1–10 nas 16 áreas da vida: o ponto de partida que a aplicação formal compara.",
    chips: ["1º encontro"],
    estacao: "roda_inicial",
    sistemaForm: "roda_vida",
  },
  {
    chave: "visao",
    titulo: ESTACOES.visao.titulo,
    descricao:
      "5 perguntas pra imaginar o futuro. Vira a Declaração de Visão no topo do PDM.",
    chips: ["Do 1º ao 4º encontro"],
    estacao: "visao",
    sistemaForm: "visao",
  },
  {
    chave: "metas",
    titulo: ESTACOES.metas.titulo,
    descricao:
      "3–5 metas com o porquê de cada uma; a dupla revisa com o modelo SMART.",
    chips: ["2º e 3º encontro"],
    estacao: "metas",
    sistemaForm: "metas",
  },
  {
    chave: "pdm",
    titulo: ESTACOES.pdm.titulo,
    descricao:
      "Documento vivo: Visão no topo e de 3 a 8 metas, cada uma com indicador, prazo e desdobramento sob ela.",
    chips: ["Construir do 1º ao 4º", "Revisar no 9º"],
    estacao: "pdm",
    sistemaForm: "pdm",
  },
  {
    chave: "avaliacao_encontro",
    titulo: ESTACOES.avaliacao_encontro.titulo,
    descricao:
      "Nota de 1 a 5 + comentário depois de cada encontro. O link é criado sozinho quando o encontro é marcado como realizado.",
    chips: ["Todo encontro"],
    estacao: "avaliacao_encontro",
  },
  {
    chave: "roda_formal",
    titulo: ESTACOES.roda_formal.titulo,
    descricao:
      "O jovem refaz as 16 notas e a dupla vê o antes e o depois sobre a leitura inicial.",
    chips: ["Do 12º ao 14º encontro"],
    estacao: "roda_formal",
    sistemaForm: "roda_vida",
  },
  {
    chave: "avaliacao_final_mentorado",
    titulo: "Avaliação Geral - 360º · mentorado(a)",
    descricao:
      "O jovem fecha o ciclo contando como foi a mentoria. A resposta conta como item feito no encerramento da dupla.",
    chips: ["16º encontro"],
    estacao: "avaliacao_360",
    sistemaForm: "avaliacao_final_mentorado",
  },
  {
    chave: "avaliacao_final_mentor",
    titulo: "Avaliação Geral - 360º · mentor(a)",
    descricao:
      "O mentor avalia o programa e a própria experiência, e registra a disponibilidade pro próximo ciclo. Também conta como item feito no encerramento da dupla.",
    chips: ["16º encontro"],
    estacao: "avaliacao_360",
    sistemaForm: "avaliacao_final_mentor",
  },
];

/** Estado do card na régua: "ainda não abriu" enquanto nenhuma turma
 *  alcançou o encontro de abertura e a janela SEGURA o papel (o card fica
 *  esmaecido e a ação vira a data de liberação por turma); "janela não
 *  aberta" quando a janela ainda não chegou mas o card abre — o caso da
 *  coordenação (REALIZA-257); "liberado" quando ao menos uma turma já
 *  chegou. A avaliação do encontro é recorrente: a tag diz o formato, não
 *  o estado. */
function TagEstado({
  trancado,
  foraDaJanela = false,
  recorrente = false,
}: {
  trancado: boolean;
  foraDaJanela?: boolean;
  recorrente?: boolean;
}) {
  if (trancado) {
    return (
      <Badge
        variant="outline"
        className="bg-muted text-xs font-medium text-muted-foreground"
      >
        <LockSimple data-icon="inline-start" size={11} aria-hidden />
        ainda não abriu
      </Badge>
    );
  }
  if (foraDaJanela) {
    return (
      <Badge
        variant="outline"
        className="text-xs font-medium text-muted-foreground"
      >
        ainda não disponível
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-xs font-medium">
      {recorrente ? "a cada encontro" : "liberado"}
    </Badge>
  );
}


/** Os 3 estados da coorte num instrumento — o resto (enviado × expirado ×
 *  a fazer) é detalhe de ficha. Atrasado ganha de aguardando. */
function contas(resolvidas: LinhaResolvida[], chave: EstacaoChave) {
  let responderam = 0;
  let aguardando = 0;
  let atrasados = 0;
  for (const r of resolvidas) {
    const e = r.estados[chave];
    if (e === "trancada") continue;
    if (r.atrasadas.has(chave)) atrasados++;
    else if (e === "respondido") responderam++;
    else aguardando++;
  }
  return { responderam, aguardando, atrasados };
}

function LinhaEstados({
  resolvidas,
  chave,
}: {
  resolvidas: LinhaResolvida[];
  chave: EstacaoChave;
}) {
  const c = contas(resolvidas, chave);
  // a avaliação do encontro é recorrente: o retrato é avaliações feitas
  // sobre encontros realizados, não duplas
  const recorrente = chave === "avaliacao_encontro";
  const feitas = resolvidas.reduce(
    (n, r) => n + r.linha.avaliacoes_encontro.feitas,
    0
  );
  const realizados = resolvidas.reduce(
    (n, r) => n + r.linha.avaliacoes_encontro.realizados,
    0
  );
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {recorrente ? (
        <span className="inline-flex items-center gap-1">
          <Check size={12} weight="bold" aria-hidden className="text-[var(--ok-text)]" />
          <b className="font-semibold tabular-nums">{feitas}</b> de {realizados} avaliados
        </span>
      ) : (
        <>
          <span className="inline-flex items-center gap-1">
            <Check size={12} weight="bold" aria-hidden className="text-[var(--ok-text)]" />
            <b className="font-semibold tabular-nums">{c.responderam}</b> responderam
          </span>
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Clock size={12} aria-hidden />
            <b className="font-semibold tabular-nums text-foreground">{c.aguardando}</b> aguardando
          </span>
        </>
      )}
      {c.atrasados > 0 && (
        <span className="inline-flex items-center gap-1 text-[var(--warn-text)]">
          <Warning size={12} weight="fill" aria-hidden />
          <b className="font-semibold tabular-nums">{c.atrasados}</b>{" "}
          {c.atrasados === 1 ? "atrasado" : "atrasados"}
        </span>
      )}
    </p>
  );
}

/** Linha da fila "atrasados": quem é, o que falta, e o lembrete direto
 *  pro jovem — o link mora na jornada dele, não depende do mentor. */
function LinhaAtrasado({
  r,
  info,
  nudge,
  meuNome,
}: {
  r: LinhaResolvida;
  info: { status: string; jovemWhatsapp: string | null } | undefined;
  nudge: Interacao | null;
  meuNome: string;
}) {
  const { linha } = r;
  const nomes = ESTACAO_CHAVES.filter((c) => r.atrasadas.has(c)).map((c) =>
    c === "avaliacao_encontro"
      ? "avaliação do encontro"
      : ESTACOES[c].titulo
  );
  const primeiro = linha.jovem_nome.split(" ")[0];
  const turma = linha.turma ? turmaCurta(linha.turma) : null;
  const lista =
    nomes.length === 1
      ? nomes[0]
      : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  const eu = meuNome.split(" ")[0];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-40 flex-1">
        <p className="text-sm font-medium">
          {linha.jovem_nome}
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {[turma, `mentor ${linha.mentor_nome}`].filter(Boolean).join(" · ")}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{lista}</p>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={`/duplas/${linha.dupla_id}?aba=instrumentos#instrumentos`}
          prefetch={false}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "min-h-11 md:pointer-fine:min-h-8"
          )}
        >
          Ver ficha
        </Link>
        {info?.status === "ativa" ? (
          <DuplaWaAcao
            duplaId={linha.dupla_id}
            destNome={linha.jovem_nome}
            telefone={info.jovemWhatsapp}
            mensagem={`Oi ${primeiro}, tudo bem? ${autoria(eu || undefined)}. ${
              nomes.length === 1 ? "Uma atividade" : "Algumas atividades"
            } da sua jornada ${nomes.length === 1 ? "está" : "estão"} esperando por você: ${lista}. É só abrir Materiais no app.`}
            nudge={{
              destino: "mentorado",
              titulo: "Sua jornada tem atividade esperando",
              href: "/jovem/materiais",
              bloqueadoAte: lembreteBloqueadoAte(nudge),
            }}
          />
        ) : (
          <Badge variant="secondary">dupla pausada</Badge>
        )}
      </div>
    </li>
  );
}

export function InstrumentosPrograma({
  papel,
  linhas,
  eventos,
  duplasInfo,
  envioLiberado,
  fichasMentor = [],
  duplaSelecionada = null,
  instrumentosSelecionada = [],
  avaliacoesSelecionada = null,
  terceirosSelecionada = null,
  nudges = {},
  meuNome = "",
}: {
  papel: Papel;
  /** as mesmas linhas do painel — vazio pro mentor (o painel é staff-only;
   *  o card dele vira catálogo sem estado agregado). */
  linhas: PainelJornadaLinha[];
  eventos: CicloEvento[];
  /** flags de e-mail das duplas — só a prévia do lote usa (coord). */
  duplasInfo: Map<
    string,
    {
      status: string;
      jovemWhatsapp: string | null;
      jovemTemEmail: boolean;
      mentorTemEmail: boolean;
    }
  >;
  envioLiberado: boolean;
  /** mentor: as duplas DPP vivas dele — o seletor filtra por mentorado e
   *  o rodapé linka a ficha da dupla em foco. */
  fichasMentor?: FichaMentor[];
  /** a dupla em foco do mentor (?dupla=, null = "Todas" — catálogo) —
   *  sem ficha ou fora da aba de instrumentos também é null */
  duplaSelecionada?: string | null;
  /** os instrumentos da dupla em foco — o estado por card sai daqui */
  instrumentosSelecionada?: InstrumentoDupla[];
  /** avaliações feitas × encontros realizados da dupla em foco (a conta
   *  da linha da página por instrumento) */
  avaliacoesSelecionada?: { feitas: number; realizados: number } | null;
  /** terceiros respondidos × indicados da dupla em foco (449/463) —
   *  fora da régua, a contagem vem direto dos contatos */
  terceirosSelecionada?: { respondidos: number; total: number } | null;
  /** último nudge por dupla — o cap de 48h do Lembrar. */
  nudges?: Record<string, Interacao>;
  meuNome?: string;
}) {
  const ehCoord = papel === "coordenacao";
  const resolvidas = resolveLinhasPainel(linhas, eventos);
  const grupos = agrupaPorTurma(resolvidas);
  const temEscopo = resolvidas.length > 0;
  const atrasados = resolvidas
    .filter((r) => r.atrasadas.size > 0)
    .sort(
      (a, b) =>
        b.atrasadas.size - a.atrasadas.size ||
        a.linha.jovem_nome.localeCompare(b.linha.jovem_nome, "pt-BR")
    );

  return (
    <section aria-labelledby="instrumentos-titulo" className="space-y-3">
      <h2 id="instrumentos-titulo" className="text-base font-semibold">
        Instrumentos do programa
      </h2>
      {/* REALIZA-440/512 — o nome do mentorado vira o controle: pills até
          3 duplas, dropdown acima; "Todas" devolve a régua ao catálogo. A
          escolha mora em ?dupla= e relê os cards com o estado daquela
          dupla (o rodapé de links miúdos saiu) */}
      {papel === "mentor" && (
        <MentoradoSeletor
          fichas={fichasMentor}
          selecionada={duplaSelecionada}
          hrefBase="/materiais?aba=instrumentos"
          comTodas
        />
      )}
      <div className="divide-y divide-border/60 border-t border-border/60">
        {CARDS.map((card) => {
          const estacao = card.estacao;
          // janelaFechada = TODA a coorte abaixo do encIni (sem linhas —
          // mentor — nunca fecha: o card é catálogo, não espelho de janela)
          const janelaFechada =
            temEscopo &&
            estacao != null &&
            estacao !== "avaliacao_encontro" &&
            resolvidas.every((r) => r.estados[estacao] === "trancada");
          // REALIZA-257: a janela do guia segura o mentor e o supervisor,
          // não a coordenação — ela consulta e emite fora da janela, e pra
          // ela a janela vira indicador. "trancado" é o estado que bloqueia
          // de fato, então nunca vale pra coord.
          const trancado = janelaFechada && !ehCoord;
          const sistemaLote = estacao ? SISTEMA_DA_ESTACAO[estacao] : null;
          const elegiveis =
            ehCoord && sistemaLote && temEscopo && estacao != null
              ? elegiveisLote(resolvidas, estacao, duplasInfo)
              : [];
          // mentor: o estado por instrumento DA DUPLA em foco — a mesma
          // régua da linha na página por instrumento (o card deixa de ser
          // catálogo cego e resume o que a dupla já fez)
          let estadoMentor: EstacaoPainelEstado | null = null;
          if (papel === "mentor" && duplaSelecionada && card.sistemaForm) {
            if (estacao === "avaliacao_360") {
              // o estado do 360º não chega ao mentor — idem a linha da
              // página por instrumento
              estadoMentor = "nao_enviado";
            } else {
              const inst = instrumentosSelecionada.find(
                (i) => i.sistema === card.sistemaForm
              );
              let entregas = (inst?.entregas ?? []).filter(
                (e) => e.destino === "mentorado"
              );
              if (card.sistemaForm === "roda_vida") {
                entregas = entregasDoMomento(
                  entregas,
                  card.chave === "roda_inicial" ? "inicial" : "formal"
                );
              }
              estadoMentor = estadoDeEntregas(entregas);
            }
          }
          // REALIZA-331: o card inteiro abre a página do instrumento —
          // /materiais/instrumentos/<chave> mostra as duplas do escopo do
          // papel com as respostas por linha (uma rota só pra coord, sup e
          // mentor; o /formularios/<id> segue pros forms de bordo). Stretched
          // link cobre o article; as ações sobem com relative.
          return (
            <article
              key={card.chave}
              className="relative -mx-2 flex flex-col gap-2 rounded-lg px-2 py-3.5 transition-colors hover:bg-muted/40 lg:flex-row lg:items-start lg:justify-between lg:gap-4"
            >
              <Link
                href={`/materiais/instrumentos/${card.chave}${
                  papel === "mentor" && duplaSelecionada
                    ? `?dupla=${duplaSelecionada}`
                    : ""
                }`}
                prefetch={false}
                aria-label={`Abrir ${card.titulo}`}
                className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start gap-2.5">
                <InstrumentoEmblema
                  instrumento={card.chave}
                  trancado={trancado}
                />
                <div className="min-w-0">
                  <h3
                    className={cn(
                      "text-sm font-semibold leading-snug",
                      trancado && "text-muted-foreground"
                    )}
                  >
                    {card.titulo}
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5">
                    {card.chips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground sm:text-[11px]"
                      >
                        {chip}
                      </span>
                    ))}
                    {temEscopo && estacao && (
                      <TagEstado
                        trancado={trancado}
                        foraDaJanela={janelaFechada && ehCoord}
                        recorrente={estacao === "avaliacao_encontro"}
                      />
                    )}
                    {papel === "mentor" &&
                      duplaSelecionada &&
                      (estacao === "avaliacao_encontro" ? (
                        avaliacoesSelecionada && (
                          <Badge variant="secondary" className="tabular-nums">
                            {avaliacoesSelecionada.feitas} de{" "}
                            {avaliacoesSelecionada.realizados} avaliados
                          </Badge>
                        )
                      ) : estadoMentor ? (
                        <BadgeEstado estado={estadoMentor} />
                      ) : null)}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {card.descricao}
              </p>
              {temEscopo && estacao && !janelaFechada && (
                <LinhaEstados resolvidas={resolvidas} chave={estacao} />
              )}
              </div>

              {/* ações do papel — a data de liberação é leitura pública do
                  programa (todo staff a vê); emitir em lote e ler respostas
                  seguem coord-only; o mentor tem o deep link da ficha */}
              {(trancado && estacao) ||
              ehCoord ||
              (papel === "mentor" && fichasMentor.length > 0) ? (
                <div className="relative flex min-w-0 flex-wrap items-center gap-2 lg:max-w-[17rem] lg:shrink-0 lg:flex-col lg:items-end lg:pt-0.5">
                  {trancado && estacao && (
                    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                      <LockSimple size={12} aria-hidden />
                      {liberaCopia(estacao, grupos)}
                    </span>
                  )}
                  {/* coordenação fora da janela: o mesmo dado de abertura,
                      sem cadeado — é indicador, o card abre (REALIZA-257) */}
                  {ehCoord && janelaFechada && estacao && (
                    <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                      <Clock size={12} aria-hidden />
                      {liberaCopia(estacao, grupos, "abre")}
                    </span>
                  )}
                  {ehCoord ? (
                    sistemaLote ? (
                      elegiveis.length > 0 ? (
                        <EnviarInstrumentoLote
                          sistema={sistemaLote}
                          estacaoTitulo={card.titulo}
                          linhas={elegiveis}
                          envioLiberado={envioLiberado}
                          contador={elegiveis.length}
                        />
                      ) : (
                        // fora da janela não há o que emitir: o índice diz
                        // quando ela abre, não que as duplas já responderam
                        !janelaFechada && (
                          <span className="text-xs text-muted-foreground lg:text-right">
                            {temEscopo
                              ? "Nada a enviar agora: as duplas já receberam ou já responderam."
                              : "Sem duplas no escopo ainda."}
                          </span>
                        )
                      )
                    ) : estacao === "avaliacao_encontro" ? (
                      <Link
                        href="/duplas"
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "min-h-11 md:pointer-fine:min-h-8"
                        )}
                      >
                        <Eye aria-hidden />
                        Ver por dupla
                      </Link>
                    ) : (
                      // 360º — a emissão é manual de encerramento, por dupla
                      <span className="text-xs text-muted-foreground lg:text-right">
                        A coordenação emite na ficha de cada dupla.
                      </span>
                    )
                  ) : null}
                  {/* "Ver respostas" virou o próprio card (stretched link
                      acima) — a ação explícita saía daqui (REALIZA-233) */}
                  {/* mentor — deep link pra seção de instrumentos da
                      ficha da dupla em foco (REALIZA-440: com várias
                      duplas a escolha mora no seletor do topo, não num
                      link miúdo por jovem) */}
                  {papel === "mentor" && duplaSelecionada && (
                    <Link
                      href={`/duplas/${duplaSelecionada}?aba=instrumentos#instrumentos`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "min-h-11 md:pointer-fine:min-h-8"
                      )}
                    >
                      <Eye aria-hidden />
                      Ficha
                    </Link>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
        {/* 9º card — avaliação por terceiros (0103/449/463): instrumento
            real do programa sem página /instrumentos/<chave> nem emissão
            em lote — o detalhe (convites, respostas, consolidação) é por
            dupla, então o card aponta pra ficha. Sem stretched link: não
            inventar rota; a ação explícita do rodapé faz o papel. */}
        <article className="relative -mx-2 flex flex-col gap-2 rounded-lg px-2 py-3.5 transition-colors hover:bg-muted/40 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start gap-2.5">
            <InstrumentoEmblema instrumento="avaliacao_terceiros" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold leading-snug">
                Avaliação por terceiros
              </h3>
              <p className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground sm:text-[11px]">
                  1º e 2º encontro
                </span>
                {papel === "mentor" &&
                  duplaSelecionada &&
                  terceirosSelecionada &&
                  terceirosSelecionada.total > 0 && (
                    <Badge variant="secondary" className="tabular-nums">
                      {terceirosSelecionada.respondidos} de{" "}
                      {terceirosSelecionada.total} respostas
                    </Badge>
                  )}
              </p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            O jovem indica pessoas que o conhecem bem e cada uma responde 2
            perguntas por um link (ou o mentor registra a resposta). Depois o
            jovem recebe um resumo sem nomes.
          </p>
          </div>
          {(ehCoord || papel === "supervisor" || (papel === "mentor" && duplaSelecionada)) && (
            <div className="relative flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end lg:pt-0.5">
              {ehCoord || papel === "supervisor" ? (
                <Link
                  href="/duplas"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "min-h-11 md:pointer-fine:min-h-8"
                  )}
                >
                  <Eye aria-hidden />
                  Ver por dupla
                </Link>
              ) : (
                <Link
                  href={`/duplas/${duplaSelecionada}?aba=instrumentos#instrumentos`}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "min-h-11 md:pointer-fine:min-h-8"
                  )}
                >
                  <Eye aria-hidden />
                  Ficha
                </Link>
              )}
            </div>
          )}
        </article>
      </div>
      {atrasados.length > 0 && (
        <section
          aria-labelledby="atrasados-titulo"
          className="border-t border-border pt-5"
        >
          <h3 id="atrasados-titulo" className="text-sm font-semibold">
            Atrasados no prazo do guia
            <span className="ml-1.5 font-normal text-muted-foreground">
              {atrasados.length}
            </span>
          </h3>
          <ul className="mt-1 divide-y divide-border/60">
            {atrasados.map((r) => (
              <LinhaAtrasado
                key={r.linha.dupla_id}
                r={r}
                info={duplasInfo.get(r.linha.dupla_id)}
                nudge={
                  nudges[r.linha.dupla_id]?.tipo === "nudge"
                    ? nudges[r.linha.dupla_id]!
                    : null
                }
                meuNome={meuNome}
              />
            ))}
          </ul>
        </section>
      )}
      {/* mentor: o estado e o envio ficam na ficha da dupla — o rodapé
          linka a da dupla em foco em vez de reimplementar estado/ação
          aqui (as outras duplas alternam pelo seletor do topo) */}
      {papel === "mentor" && duplaSelecionada && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Estado e envio por dupla na ficha:{" "}
          <Link
            href={`/duplas/${duplaSelecionada}?aba=instrumentos#instrumentos`}
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            {fichasMentor.find((f) => f.id === duplaSelecionada)?.jovemNome}
          </Link>
        </p>
      )}
      {/* coord-only: os instrumentos que sobraram em /formularios são os
          intakes de matching — os fechamentos da jornada moram aqui */}
      {ehCoord && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          As inscrições de matching ficam em{" "}
          <Link
            href="/formularios"
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            Formulários
          </Link>
          .
        </p>
      )}
    </section>
  );
}
