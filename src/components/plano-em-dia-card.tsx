import Link from "next/link";
import {
  CaretDown,
  ChatsCircle,
  Flag,
  Info,
  SunHorizon,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import { formatDate, formatDateTime } from "@/lib/ciclo";
import {
  rotuloRitmo,
  type PassoPlano,
  type PlanoEmDia,
} from "@/lib/plano-em-dia";
import {
  diaMes,
  rotuloSessao,
  sessoesDoEscopo,
} from "@/lib/plano-combinado";
import type { LadoPlano } from "@/lib/plano-servico";
import type { Dupla } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NovoChamadoDialog } from "@/components/novo-chamado-dialog";
import { CombinarPlano } from "@/components/combinar-plano";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PillPlano } from "@/components/plano-em-dia-pecas";
import {
  RecessoDecisao,
  type RecessoDaFicha,
} from "@/components/recesso-dupla-card";

// "Para ficar em dia" (REALIZA-397/459/513/518) — a projeção honesta da
// dupla: quando o ritmo fecha antes do encerramento o card mostra a
// data e abre o "Combinar o plano"; quando nem 1 por dia fecha, ele diz
// isso e aponta a conversa com a coordenação — nunca promete o que o
// calendário não comporta. 518: o card virou leitura — agendar passo a
// passo e declarar recesso aqui dentro saíram; o gesto inteiro (ritmo,
// recesso, grade, combinado) mora na superfície dedicada, e o card só
// mostra onde a decisão da dupla ainda falta.
// 025 (FR-006): com combinado valendo (planoVivo) o card vira FAIXA — a
// projeção que o combinado já carrega não se repete (headline feliz,
// quadrados, passos, avisos não montam); ficam os alertas que o
// combinado não tem (conversa, "não fecha"), as pendências exclusivas
// (recessos, registro em atraso) e a saída "Ver o plano". As
// âncoras #plano-em-dia (e-mail) e #recesso-dupla (fila) seguem vivas.

const REGRAS: { termo: string; texto: string }[] = [
  {
    termo: "Quantos por semana",
    texto:
      "Dá para marcar dois na mesma semana, com pelo menos 2 dias entre eles. No máximo, 1 por dia.",
  },
  {
    termo: "Tempo para praticar",
    texto:
      "Alguns encontros pedem uma tarefa prática. O seguinte espera uma semana, mesmo com pressa.",
  },
  {
    termo: "Ficar em dia",
    texto:
      "É não dever mais nenhum encontro, contando os que vencem enquanto vocês recuperam.",
  },
  {
    termo: "Recesso e fim do ciclo",
    texto:
      "São datas fixas. Só o recesso muda, se a dupla decidir continuar se encontrando nele.",
  },
];

const PASSA_DO_ENCERRAMENTO =
  "A data sugerida passa do encerramento do ciclo.";

export function PlanoEmDiaCard({
  plano,
  dupla,
  souMentor,
  souStaff = false,
  planoVivo = false,
  recessos = [],
  melhor = null,
  registrosAcima = [],
}: {
  plano: Extract<PlanoEmDia, { aplicavel: true }>;
  dupla: Dupla;
  souMentor: boolean;
  /** coordenação ou supervisor da dupla — leem o plano inteiro e também
   *  podem propor pela superfície (a RPC revalida). */
  souStaff?: boolean;
  /** Já existe combinado aberto — a proposta dupla não cabe; o card
   *  aponta pra ele. */
  planoVivo?: boolean;
  /** Encontros cujo "Registrar" a ficha já mostra acima deste bloco. */
  registrosAcima?: string[];
  /** Recessos vigentes/futuros do cronograma — estado tri-estado. */
  recessos?: RecessoDaFicha[];
  /** Motor de cenários (1126): caminho viável mais cedo quando a
   *  simulação base não fecha — o card abre por ele em vez de dizer que
   *  só a coordenação resolve. */
  melhor?: {
    rotulo: string;
    data: string | null;
    sessoes: number;
    decisaoRecesso: "pausa" | "segue" | null;
    fusao: number[][];
    /** Passos completos do caminho de menor fricção — a lista e os
     *  quadrados mostram exatamente o que a proposta envia. */
    passos?: PassoPlano[];
  } | null;
}) {
  const conversa = plano.estado === "conversa";
  // 1126: "conversa" é o veredito da simulação base, não do calendário —
  // com caminho viável o card promete a data do caminho
  const viavel = conversa && melhor?.data ? melhor : null;
  // 518: o card é leitura pra todo mundo — "mentor vs staff" só sobra na
  // copy ("vocês" vs "a dupla") e no registro de pendências, que segue
  // do lado do mentor
  const lado: LadoPlano = souMentor ? "mentor" : "staff";
  const podeChamar = (souMentor || souStaff) && dupla.status === "ativa";
  // o caminho de menor fricção é a proposta que a superfície envia — a
  // lista e a régua não podem mostrar a simulação base quando ela diverge
  const passosPlano = melhor?.passos?.length ? melhor.passos : plano.passos;
  const agendaveis = passosPlano.filter((p) => p.acao !== "travado");
  const registros = plano.pendenciasRegistro.filter(
    (p) => !registrosAcima.includes(p.encontroId)
  );

  // 018: a marca de sessão combinada vira o rótulo da linha — a projeção
  // mostra a decisão do mesmo jeito que o combinado lê depois
  const sessaoTxt = new Map<number, string>();
  for (const nums of sessoesDoEscopo(passosPlano).values())
    for (const n of nums) sessaoTxt.set(n, rotuloSessao(n, nums));
  // o mesmo aviso em várias linhas vira uma frase só, acima da lista
  const vezes = new Map<string, number>();
  for (const p of passosPlano)
    if (p.aviso) vezes.set(p.aviso, (vezes.get(p.aviso) ?? 0) + 1);
  const avisosRepetidos = [...vezes]
    .filter(([a, n]) => n > 1 && a !== PASSA_DO_ENCERRAMENTO)
    .map(([a]) => a);
  const observacoes = [
    ...avisosRepetidos,
    ...(planoVivo ? [] : plano.avisos),
  ];
  const [proximo, ...depois] = passosPlano;

  const linha = (p: PassoPlano) => {
    const fora =
      p.acao !== "travado" &&
      plano.encerramento != null &&
      p.data > plano.encerramento;
    return (
      <li key={p.numero} className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full font-mono text-xs font-semibold tabular-nums",
            p.acao === "travado"
              ? "bg-muted text-muted-foreground"
              : "bg-[var(--destaque)]/15 text-foreground"
          )}
        >
          {p.numero}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm">{p.titulo}</p>
          <p className="text-sm tabular-nums text-muted-foreground">
            {p.acao === "travado" ? "Já marcado para " : "Data sugerida: "}
            <span className="font-medium text-foreground">
              {formatDate(p.data)}
            </span>
          </p>
          {fora && (
            <p className="text-xs font-medium text-[var(--danger-text)]">
              Fica depois do encerramento do ciclo
            </p>
          )}
          {p.foraDaGrade && (
            <p className="text-xs text-muted-foreground">
              Fora dos dias livres que{" "}
              {souMentor ? "vocês marcaram" : "a dupla marcou"}
            </p>
          )}
          {sessaoTxt.has(p.numero) && (
            <p className="text-xs text-muted-foreground">
              {sessaoTxt.get(p.numero)}
            </p>
          )}
          {p.precondicao && (
            <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
              <Flag size={12} aria-hidden className="mt-0.5 shrink-0" />
              Precisa antes: {p.precondicao}
            </p>
          )}
          {p.aviso &&
            !avisosRepetidos.includes(p.aviso) &&
            !(fora && p.aviso === PASSA_DO_ENCERRAMENTO) && (
              <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                <Warning size={12} aria-hidden className="mt-0.5 shrink-0" />
                {p.aviso}
              </p>
            )}
        </div>
      </li>
    );
  };

  const recessosSemResposta = recessos.filter((r) => r.usa == null);
  // antes do combinado o mentor responde dentro do "Combinar o plano";
  // com plano valendo esse botão some, então a resposta mora aqui. Na
  // proposta quem pergunta é o card do plano, junto do aceite
  const proposta = (dupla.planos ?? []).some((p) => p.status === "proposto");
  const respondeAqui = souMentor && planoVivo && !proposta;
  const soAvisaRecesso =
    souMentor && !planoVivo && recessosSemResposta.length === recessos.length;

  // com o plano valendo e nada a alertar, o card do plano logo abaixo já
  // diz tudo: aqui fica só o recesso, e a âncora do e-mail segue viva
  const soRecesso =
    planoVivo &&
    !conversa &&
    plano.dataRecuperacao != null &&
    plano.pendenciasRegistro.length === 0 &&
    (souMentor || plano.recessosPendentes.length === 0);
  const blocoRecesso =
    recessos.length > 0 ? (
      // a âncora do recesso é a mesma do card standalone — a fila do
      // staff aponta pra #recesso-dupla e cai aqui quando o plano está
      // na tela (RecessoDuplaCard nunca monta junto)
        <div
          id="recesso-dupla"
          className={cn(
            "scroll-mt-20",
            !soRecesso && "mt-4 border-t border-border pt-3"
          )}
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <SunHorizon size={14} aria-hidden />
            {recessos.length > 1 ? "Recessos no caminho" : "Recesso no caminho"}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {!souMentor
              ? "A decisão é da dupla."
              : soAvisaRecesso
                ? `De ${recessos.map((r) => `${diaMes(r.inicio)} a ${diaMes(r.fim)}`).join(" e de ")}. Ao combinar o plano, vocês dizem se pausam os encontros ou seguem se encontrando.`
                : respondeAqui
                  ? recessosSemResposta.length > 0
                    ? "Digam se pausam os encontros ou seguem se encontrando. A resposta não muda as datas que já estão no plano."
                    : "Mudar a resposta não altera as datas que já estão no plano."
                  : proposta
                    ? "Se pausam os encontros ou seguem se encontrando, vocês respondem junto com o plano."
                    : "Se pausam os encontros ou seguem se encontrando."}
          </p>
          {!soAvisaRecesso && (
            <div className="mt-2.5 space-y-2">
              <RecessoDecisao
                duplaId={dupla.id}
                recessos={recessos}
                podeDeclarar={respondeAqui}
              />
            </div>
          )}
        </div>
    ) : null;

  // na proposta o recesso é perguntado junto do aceite, no card do plano
  if (soRecesso && (!blocoRecesso || (souMentor && proposta)))
    return (
      <>
        <span id="plano-em-dia" aria-hidden className="absolute scroll-mt-20" />
        {blocoRecesso && (
          <span id="recesso-dupla" aria-hidden className="absolute scroll-mt-20" />
        )}
      </>
    );
  if (soRecesso)
    return (
      <section
        id="plano-em-dia"
        aria-label="Recesso no caminho"
        className="scroll-mt-20 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]"
      >
        {blocoRecesso}
      </section>
    );

  return (
    <section
      // a âncora é o card inteiro (link do e-mail #plano-em-dia); o h2 só
      // rotula — id próprio pra não dividir o alvo do deep link
      id="plano-em-dia"
      aria-labelledby="plano-em-dia-titulo"
      className="scroll-mt-20 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 pt-2 sm:pt-1">
          <h2 id="plano-em-dia-titulo" className="text-lg font-semibold tracking-tight">
            Para ficar em dia
          </h2>
          {conversa &&
            (viavel ? (
              <PillPlano tom="atencao">
                {viavel.decisaoRecesso === "segue"
                  ? plano.recessosPendentes.length > 0
                    ? "Se seguirem no recesso"
                    : "Encontros no recesso"
                  : viavel.fusao.length > 0
                    ? "Com encontros juntos"
                    : "Com ajuste"}
              </PillPlano>
            ) : (
              <PillPlano tom="risco">Não fecha até o encerramento</PillPlano>
            ))}
        </div>
        <ComoCalcula />
      </div>

      {conversa && viavel ? (
        <div className="mt-4">
          <p className="text-base font-semibold">
            Em dia a partir de{" "}
            <span className="whitespace-nowrap tabular-nums">
              {formatDate(viavel.data!)}
            </span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {viavel.rotulo.charAt(0).toUpperCase() + viavel.rotulo.slice(1)}
            {plano.encerramento
              ? `, antes do encerramento (${formatDate(plano.encerramento)})`
              : ""}
            .
          </p>
          {plano.dataProjetada && (
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              Sem mudança, só em {formatDate(plano.dataProjetada)}
              {plano.cabemAteEncerramento
                ? `; cabem ${plano.cabemAteEncerramento.cabem} dos ${plano.cabemAteEncerramento.faltam} encontros`
                : ""}
              .
            </p>
          )}
        </div>
      ) : conversa ? (
        <div className="mt-4">
          <p className="text-base font-semibold">
            Nem com 1 encontro por dia fecha
          </p>
          {plano.cabemAteEncerramento && (
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              Cabem {plano.cabemAteEncerramento.cabem} dos{" "}
              {plano.cabemAteEncerramento.faltam} encontros que faltam
              {plano.encerramento
                ? ` até o encerramento (${formatDate(plano.encerramento)})`
                : ""}
              .
            </p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {plano.sugestao}
          </p>
          {plano.alternativaRecesso && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
              <SunHorizon size={14} aria-hidden className="mt-0.5 shrink-0" />
              {souMentor
                ? "Se vocês seguirem se encontrando no recesso, "
                : "Se a dupla seguir se encontrando no recesso, "}
              {rotuloRitmo(plano.alternativaRecesso.ritmo)} fecha o plano em{" "}
              {formatDate(plano.alternativaRecesso.data)}.
            </p>
          )}
        </div>
      ) : plano.dataRecuperacao ? (
        // a data real é a do combinado — a faixa não repete a headline
        // feliz; os estados de alerta (conversa acima, "não fecha"
        // abaixo) ficam porque o combinado não os carrega (025, FR-006)
        !planoVivo && (
          <div className="mt-2">
            <p className="text-base font-semibold">
              Em dia a partir de{" "}
              <span className="whitespace-nowrap tabular-nums">
                {formatDate(plano.dataRecuperacao)}
              </span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {agendaveis.length}{" "}
              {agendaveis.length === 1
                ? "encontro pra repor"
                : "encontros pra repor"}
              , com {rotuloRitmo(plano.ritmo)}.
            </p>
          </div>
        )
      ) : (
        <div className="mt-4">
          <p className="text-base font-semibold">
            Não fecha até o encerramento
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {plano.alternativaRitmo
              ? `Com ${rotuloRitmo(plano.alternativaRitmo.ritmo)} ficariam em dia em ${formatDate(plano.alternativaRitmo.data)}.`
              : plano.sugestao}
          </p>
        </div>
      )}

      {/* pra dupla a decisão acontece no combinado; staff lê o mesmo
          quadro como acompanhamento — a proposta sai com a suposição de
          pausa e a dupla confirma ou troca no aceite */}
      {!souMentor && plano.recessosPendentes.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {`${plano.recessosPendentes.length === 1 ? "Falta a dupla decidir o recesso." : `Falta a dupla decidir ${plano.recessosPendentes.length} recessos.`} Este plano foi montado prevendo pausa ${
            plano.recessosPendentes.length === 1
              ? "no recesso"
              : "nos recessos"
          }. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando.`}
        </p>
      )}

      {registros.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-sm font-semibold text-foreground">
            {souMentor ? "Antes, registre o que já passou" : "Falta registro"}
          </p>
          {souMentor && !planoVivo && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              Com o registro em dia, as datas do plano saem certas.
            </p>
          )}
          <ul className="mt-2 space-y-3">
            {registros.map((p) => (
              <li
                key={p.encontroId}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-sm"
              >
                <span className="min-w-0 text-muted-foreground">
                  {p.numero}º encontro{" "}
                  {p.estado === "limbo"
                    ? `estava marcado para ${formatDateTime(p.dataHora)}`
                    : "aconteceu e está sem registro"}
                </span>
                {souMentor && (
                  <Link
                    // mesmo destino do botão do topo da ficha, que tem o
                    // mesmo nome
                    href={`/duplas/${dupla.id}/registrar/${p.encontroId}`}
                    className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
                  >
                    Registrar {p.numero}º encontro
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* um gatilho só: ritmo, recesso e grade viram pergunta por tela na
          superfície; com combinado aberto a saída é ver o que está valendo */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {planoVivo ? (
          <Link
            // caminho da ficha + âncora: cai na aba certa e rola pro
            // combinado mesmo com a aba errada na query
            href={`/duplas/${dupla.id}#acordos`}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Ver o plano
          </Link>
        ) : (
          // com registro atrasado o primeiro passo é registrar; o plano
          // continua liberado, só não é o destaque
          <CombinarPlano
            duplaId={dupla.id}
            lado={lado}
            variante={
              souMentor && plano.pendenciasRegistro.length > 0
                ? "outline"
                : "default"
            }
          />
        )}
        {conversa && !viavel && podeChamar && (
          <NovoChamadoDialog
            papel={souMentor ? "mentor_dpp" : "coordenacao"}
            duplaId={dupla.id}
            inicial={{
              categoria: "metodologia",
              assunto: `Plano "ficar em dia" não fecha até o encerramento`,
              mensagem: plano.sugestao,
            }}
            trigger={
              <Button type="button" variant="outline" size="lg">
                <ChatsCircle aria-hidden />
                Pedir apoio
              </Button>
            }
          />
        )}
      </div>

      {!planoVivo && proximo && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-sm text-muted-foreground">Próximo passo</p>
          <ol className="mt-2">{linha(proximo)}</ol>
          {(depois.length > 0 || observacoes.length > 0) && (
            <details className="group mt-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-9 [&::-webkit-details-marker]:hidden">
                {depois.length > 1
                  ? `Ver as outras ${depois.length} datas`
                  : depois.length === 1
                    ? "Ver a outra data"
                    : "Ver observações"}
                <CaretDown
                  size={14}
                  aria-hidden
                  className="shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              {observacoes.length > 0 && (
                <ul className="mb-3 space-y-1 text-sm text-muted-foreground">
                  {observacoes.map((a) => (
                    <li key={a} className="flex items-start gap-1.5">
                      <Warning size={14} aria-hidden className="mt-0.5 shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              )}
              {depois.length > 0 && (
                <ol className="space-y-3">{depois.map(linha)}</ol>
              )}
            </details>
          )}
        </div>
      )}

      {blocoRecesso}
    </section>
  );
}

function ComoCalcula() {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Como calculamos as datas"
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:size-8"
      >
        <Info size={18} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" tabIndex={0} className="w-[min(22rem,calc(100vw-2rem))] p-4">
        <p className="text-sm font-semibold">Como calculamos as datas</p>
        <dl className="mt-3 grid gap-3 text-sm">
          {REGRAS.map((r) => (
            <div key={r.termo}>
              <dt className="font-semibold">{r.termo}</dt>
              <dd className="mt-0.5 text-muted-foreground">{r.texto}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
