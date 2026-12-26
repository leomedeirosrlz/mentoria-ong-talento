import Link from "next/link";
import type { ReactNode } from "react";
import {
  CalendarPlus,
  Eye,
  Flag,
  Sparkle,
  Users,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  contextoDuplaAux,
  duplasPorTurma,
  itensConsolidados,
  type ItemConsolidado,
} from "@/lib/agenda-auxiliar";
import { itensDaSemanaPrograma, saudeDoRecorte } from "@/lib/agenda-coordenacao";
import {
  situacaoDaDupla,
  SITUACAO_DUPLA_LABEL,
} from "@/lib/dupla-desfecho";
import { msgsContato } from "@/lib/whatsapp-msgs";
import { turmaCurta, turmaLonga } from "@/lib/turma";
import {
  lembreteBloqueadoAte,
  saudadeDaDupla,
  semanaBounds,
  toDateStr,
  type DuplaSaude,
  type Semaforo,
} from "@/lib/ciclo";
import {
  primeiroNomeDaDupla,
  rotuloDiaAgenda,
} from "@/lib/agenda-minha";
import type { Interacao } from "@/lib/interacoes";
import type {
  CicloEvento,
  Cronograma,
  Dupla,
} from "@/lib/types";
import { avatarPublicUrl } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/avatar";
import { AuxCardAcoes } from "@/components/aux-card-acoes";
import { PONTO_SITUACAO, TEXTO_SITUACAO } from "@/components/dupla-linha";
import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import { SemanaDoPrograma } from "@/components/semana-do-programa";
import { PAINEL_AGENDA } from "@/lib/agenda-abas";
import { SaudePrograma } from "@/components/saude-programa";
import {
  lembreteDaDupla,
  mesLongo,
  PillTurma,
  semanaIso,
  Tag,
  type TomTag,
} from "@/components/agenda-partes";

const fmtHoraMin = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

/** Agenda do auxiliar executivo (WP5 · mock v6): supervisiona, não agenda —
 *  nenhuma superfície aqui marca encontro de dupla. Duas abas (por
 *  `?aba=` como o resto da agenda): "Por turma" agrupa as supervisionadas
 *  pelo calendário delas e "Consolidada" vira a agenda única da pessoa —
 *  encontros das duplas, eventos oficiais e sessões
 *  esp em modo convidado ("só acompanhamento"). Derivações todas em
 *  lib/agenda-auxiliar (pura). */
export function AgendaAuxiliar({
  duplas,
  eventos,
  cronogramas,
  nudges,
  meuNome,
  hoje,
  agora: agoraMs,
  comLinkDia,
  consolidada,
  abas,
  seletorContexto,
  contextoTurma,
}: {
  /** Só as duplas que eu supervisiono (a página filtra), no recorte da
   *  turma em foco quando houver. */
  duplas: Dupla[];
  eventos: CicloEvento[];
  cronogramas: Cronograma[];
  /** getUltimasInteracoes — pro cap de 48h do Lembrar. */
  nudges: Record<string, Interacao>;
  /** Primeiro nome — assina a mensagem do lembrete. */
  meuNome: string;
  /** "YYYY-MM-DD" de hoje (São Paulo). */
  hoje: string;
  /** epoch ms do mesmo "agora" da page — semáforo/limbo/cap ancoram no
   *  snapshot do request, não num segundo `new Date()` do RSC. */
  agora: number;
  /** supervisor+mentor tem superfície de dia (o guard da page escapa o
   *  `?dia=` pro calendário DPP dele); pro supervisor puro o card não
   *  pode prometer um link que o ramo dele engole. */
  comLinkDia: boolean;
  /** Aba ativa — default "Por turma". */
  consolidada: boolean;
  /** Barra de modos da página (AbasAgenda) — uma por página, no header. */
  abas?: ReactNode;
  /** Seletor de contexto de turma (REALIZA-73) — à direita do h1, com as
   *  turmas do escopo dele (mesma régua da home). */
  seletorContexto?: ReactNode;
  /** Faixa "Mostrando: Turma N · ver todas" — sob o header quando há foco. */
  contextoTurma?: ReactNode;
}) {
  const agora = new Date(agoraMs);
  const grupos = duplasPorTurma(duplas, cronogramas, eventos, agora);
  const itens = itensConsolidados(duplas, eventos, agora);
  const saudePorId = new Map(
    duplas.map((d) => [d.id, saudadeDaDupla(d, eventos, agora)])
  );
  const duplasPorId = new Map(duplas.map((d) => [d.id, d]));
  // cronogramas das supervisionadas — recorte da faixa "Semana do programa"
  const cronosDelas = new Set(
    duplas.flatMap((d) => (d.cronograma_id ? [d.cronograma_id] : []))
  );
  // a lista só exibe ativa/pausada (mesmo filtro da lib) — encerradas ficam
  // fora da agenda
  const correndo = duplas.filter(
    (d) => d.status === "ativa" || d.status === "pausada"
  );
  // coorte "sem encontro agendado" — as duplas atrás dos itens a_agendar
  // da consolidada (uma por dupla, na ordem da fila)
  const semAgenda = [
    ...new Map(
      itens
        .filter((i) => i.tipo === "a_agendar" && i.duplaId != null)
        .map((i) => {
          const d = duplasPorId.get(i.duplaId!);
          return [
            i.duplaId!,
            d
              ? `${primeiroNomeDaDupla(d) || d.mentorado.nome.split(" ")[0]} (${turmaCurta(d.turma)})`
              : null,
          ] as const;
        })
        .filter((x): x is readonly [string, string] => x[1] != null)
    ).values(),
  ];

  return (
    <div className="space-y-6">
      {/* header + barra compartilhados com a aba Calendário do supervisor+mentor:
          trocar de aba não reescreve o h1 nem o recorte das turmas */}
      <CabecalhoAuxiliar duplas={duplas} hoje={hoje} seletor={seletorContexto} />

      {contextoTurma}

      {abas}

      <div id={PAINEL_AGENDA} role="tabpanel" className="space-y-6">
        {!consolidada && correndo.length > 0 && (
          <SaudePrograma
            saude={saudeDoRecorte(duplas, eventos, agora)}
            nivel="h2"
            linkBase="/duplas"
          />
        )}

        {!consolidada ? (
          <div className="space-y-6">
            {grupos.length === 0 ? (
              <p className="max-sm:border-t max-sm:border-dashed max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:border sm:border-dashed sm:px-4 sm:py-3 text-sm text-muted-foreground">
                Você ainda não supervisiona nenhuma dupla. Quando a coordenação
                atribuir, elas aparecem aqui por turma.
              </p>
            ) : (
              grupos.map((g) => {
                // grupo sem cronograma = trilhas esp supervisionadas — "Sem
                // turma" mentiria; quando toda a dupla é trilha, nomeia o tipo
                const rotuloGrupo =
                  g.cronogramaId == null &&
                  g.duplas.every((d) => d.trilha === "especialista")
                    ? "Trilhas de especialista"
                    : g.rotulo;
                return (
                <section
                  key={g.cronogramaId ?? "sem-turma"}
                  aria-label={`Duplas da ${g.turma ? turmaLonga(g.turma) : "trilha de especialista"}`}
                  className="space-y-3"
                >
                  <h2 className="text-lg font-semibold tracking-tight">{rotuloGrupo}</h2>
                  <div className="grid items-start gap-4 lg:grid-cols-2">
                    {g.duplas.map((d) => (
                      <CardDuplaAux
                        key={d.id}
                        dupla={d}
                        saude={saudePorId.get(d.id)!}
                        contexto={contextoDuplaAux(d, eventos, agora)}
                        nudge={
                          nudges[d.id]?.tipo === "nudge" ? nudges[d.id] : null
                        }
                        eventos={eventos}
                        meuNome={meuNome}
                        agora={agora}
                      />
                    ))}
                  </div>
                </section>
                );
              })
            )}

            {semAgenda.length > 0 && (
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-[var(--warn)]/60 bg-[var(--warn)]/[0.07] p-4">
                <Warning
                  size={20}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-[var(--warn-text)]"
                />
                <div>
                  <p className="text-sm font-semibold">
                    Sem encontro agendado ({semAgenda.length})
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {semAgenda.join(", ")}. Use{" "}
                    <b className="font-medium text-foreground">Lembrar</b>. Quem
                    agenda é a dupla.
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <ConsolidadaAux
            itens={itens}
            duplasPorId={duplasPorId}
            nudges={nudges}
            eventos={eventos}
            meuNome={meuNome}
            hoje={hoje}
            agora={agora}
          />
        )}

        {/* a mesma faixa "Semana do programa" da coordenação (v8b), com o
            denominador do escopo do auxiliar: os oficiais dos cronogramas
            das supervisionadas. "o que cobre" porque
            quem lê monitora — o card não agenda nada. */}
        <SemanaDoPrograma
          itens={itensDaSemanaPrograma(
            // recorte do escopo: só eventos dos cronogramas das
            // supervisionadas — a faixa da aux nunca mostra turma alheia
            eventos.filter((e) => cronosDelas.has(e.cronograma_id)),
            cronogramas.filter((c) => cronosDelas.has(c.id)),
            agora,
            // meta "N duplas" conta as supervisionadas daquele cronograma
            duplas
          )}
          hoje={hoje}
          modo="coord"
          comLinkDia={comLinkDia}
          titulo="Semana do programa"
          ariaLabel="Semana do programa"
        />
      </div>
    </div>
  );
}

/** Header do auxiliar — o mesmo na aba Calendário de quem é supervisor+mentor
 *  (a página monta o calendário com a superfície de equipe). Fora do
 *  componente pra que as abas leiam um h1 só. */
export function CabecalhoAuxiliar({
  duplas,
  hoje,
  seletor,
}: {
  /** Duplas supervisionadas (a página já filtra pelo escopo). */
  duplas: Dupla[];
  hoje: string;
  /** Seletor de contexto de turma — encosta à direita do header quando a
   *  página manda (multi-turma no escopo dele, REALIZA-73). */
  seletor?: ReactNode;
}) {
  const correndo = duplas.filter(
    (d) => d.status === "ativa" || d.status === "pausada"
  );
  // cabeçalho cita as turmas na forma narrativa — dedup já no label
  // ("T1" e "T1 · 2026/2027" exibem a mesma "Turma 1")
  const turmasTxt = [
    ...new Set(correndo.map((d) => turmaLonga(d.turma)).filter(Boolean)),
  ];
  const { seg, dom } = semanaBounds(new Date(`${hoje}T12:00:00Z`));
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Agenda das minhas duplas
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {turmasTxt.join(" e ")}
          {correndo.length > 0 &&
            `${turmasTxt.length > 0 ? " · " : ""}semana ${semanaIso(hoje)}, ${Number(seg.slice(8, 10))} a ${Number(dom.slice(8, 10))} de ${mesLongo(dom)}`}
        </p>
      </div>
      {seletor}
    </header>
  );
}

// ---------- card da dupla (aba Por turma) ----------

const SEM_CARD: Record<Semaforo, { tom: TomTag; rotulo: string }> = {
  // dupla em dia é neutra: sem cor de status
  ok: { tom: "muted", rotulo: "Em dia" },
  atencao: { tom: "warn", rotulo: "Atenção" },
  risco: { tom: "danger", rotulo: "Risco" },
};

// label canônico da situação (desfecho separa Desistente × Encerrada)
const rotuloStatus = (d: Dupla): string =>
  d.status === "ativa" ? "" : SITUACAO_DUPLA_LABEL[situacaoDaDupla(d)];

/** O sinal mais grave que um lembrete endereça — o primeiro da fila do
 *  semáforo já vem na ordem de prioridade; o mapa traduz pro caso do
 *  catálogo (preventivo/estagnacao/avaliações caem no lembrete-padrão de
 *  marcar o encontro). */
function casoLembreteAux(
  saude: DuplaSaude
): "limbo" | "registro_pendente" | "atraso" | "sem_data" {
  const t = saude.sinais[0]?.tipo;
  if (t === "limbo") return "limbo";
  if (t === "registro_pendente") return "registro_pendente";
  if (t === "atraso") return "atraso";
  return "sem_data";
}

function CardDuplaAux({
  dupla: d,
  saude,
  contexto,
  nudge,
  eventos,
  meuNome,
  agora,
}: {
  dupla: Dupla;
  saude: DuplaSaude;
  contexto: { texto: string; problema: boolean };
  nudge: Interacao | null;
  eventos: CicloEvento[];
  meuNome: string;
  agora: Date;
}) {
  const nome =
    d.mentorado?.nome_social || d.mentorado?.nome || "Jovem";
  const tag =
    d.status !== "ativa"
      ? { tom: "muted" as TomTag, rotulo: rotuloStatus(d) }
      : SEM_CARD[saude.semaforo];
  const situacao =
    tag.tom === "danger" ? "risco" : tag.tom === "warn" ? "atencao" : "neutro";
  // em atenção sem problema na 1ª frase, a pendência vem no fim: nada se recolhe
  const [principal, ...demais] =
    situacao !== "neutro" && !contexto.problema
      ? [contexto.texto]
      : // a pendência e o encaminhamento ficam no primeiro olhar, mesmo na 2ª frase
        contexto.texto.split(
          /(?<=\.)\s+(?!Sem encontro agendado(?: nesta semana)? \(prazo|Levar à coordenação)/
        );
  // Lembrar existe quando há pendência apontável — em dia não leva nudge
  const lembrete =
    d.status === "ativa" && saude.sinais.length > 0
      ? lembreteDaDupla(d, casoLembreteAux(saude), eventos, meuNome, agora)
      : null;
  return (
    <article className="max-sm:border-t max-sm:border-border max-sm:pt-4 sm:rounded-xl sm:border sm:bg-card sm:p-4">
      <div className="flex items-center gap-2.5">
        <Avatar
          papel="mentorado"
          nome={nome}
          size={40}
          src={
            d.mentorado?.avatar_path
              ? avatarPublicUrl(d.mentorado.avatar_path)
              : null
          }
        />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-snug">{nome}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            mentor: {d.mentor?.nome_social || d.mentor?.nome}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 whitespace-nowrap text-sm",
            TEXTO_SITUACAO[situacao]
          )}
        >
          {PONTO_SITUACAO[situacao] && (
            <span aria-hidden className={cn("size-2 rounded-full", PONTO_SITUACAO[situacao])} />
          )}
          {tag.rotulo}
        </span>
      </div>
      <p
        className={cn(
          "mt-2.5 text-sm leading-snug",
          !contexto.problema && "text-muted-foreground"
        )}
      >
        {principal}
      </p>
      {demais.length > 0 && (
        <details className="w-fit max-w-full text-xs text-muted-foreground">
          <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4 md:pointer-fine:min-h-6">
            Detalhes
          </summary>
          <p className="pb-1">{demais.join(" ")}</p>
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* primária visível (REALIZA-186): Lembrar — mostra o cap de 48h
            inline. Supervisão + ficha vão pro ⋯ quando as 3 existem */}
        {lembrete && (
          // o botão compartilhado esconde o rótulo no celular: aqui ele aparece
          <span className="[&_button]:min-h-11 [&_button]:w-auto [&_button]:px-3 [&_button>span]:inline md:pointer-fine:[&_button]:min-h-8">
          <DuplaWaAcao
            duplaId={d.id}
            destNome={d.mentor?.nome_social || d.mentor?.nome || "mentor"}
            telefone={d.mentor?.whatsapp ?? null}
            mensagem={lembrete.corpo}
            destinatarios={{
              // a pendência é do mentor; o jovem recebe o check-in neutro
              padrao: "mentor",
              mentor: {
                nome: d.mentor?.nome_social || d.mentor?.nome || "mentor",
                telefone: d.mentor?.whatsapp ?? null,
                mensagem: lembrete.corpo,
              },
              mentorado: {
                nome,
                telefone: d.mentorado?.whatsapp ?? null,
                mensagem:
                  msgsContato({
                    eu: meuNome,
                    mentorNome: (
                      d.mentor?.nome_social ||
                      d.mentor?.nome ||
                      ""
                    ).split(" ")[0],
                    mentoradoNome: nome,
                  }).mentorado ?? "",
              },
            }}
            nudge={{
              destino: "mentor",
              titulo: lembrete.titulo,
              href: lembrete.href ?? `/duplas/${d.id}`,
              bloqueadoAte: lembreteBloqueadoAte(nudge, agora),
            }}
          />
          </span>
        )}
        <AuxCardAcoes
          href={`/duplas/${d.id}`}
        />
      </div>
    </article>
  );
}

// ---------- aba Consolidada ----------

const ICONE_TIPO: Record<ItemConsolidado["tipo"], typeof Users> = {
  encontro: Users,
  sessao_esp: Sparkle,
  oficial: Flag,
  a_agendar: CalendarPlus,
};

const ROTULO_TIPO: Record<ItemConsolidado["tipo"], string> = {
  encontro: "Encontro",
  sessao_esp: "Trilha de especialista",
  oficial: "Evento oficial",
  a_agendar: "A agendar",
};

function ConsolidadaAux({
  itens,
  duplasPorId,
  nudges,
  eventos,
  meuNome,
  hoje,
  agora,
}: {
  itens: ItemConsolidado[];
  duplasPorId: Map<string, Dupla>;
  nudges: Record<string, Interacao>;
  eventos: CicloEvento[];
  meuNome: string;
  hoje: string;
  agora: Date;
}) {
  // UTC-noon — meio-dia local anda um dia em fusos a frente de SP
  const amanha = toDateStr(
    new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000)
  );
  const gruposDia = new Map<string, ItemConsolidado[]>();
  for (const i of itens) gruposDia.set(i.diaKey, [...(gruposDia.get(i.diaKey) ?? []), i]);
  const dias = [...gruposDia.keys()].sort();
  const rotulo = (dia: string) => {
    const r = rotuloDiaAgenda(dia);
    const prefixo = dia === hoje ? "Hoje · " : dia === amanha ? "Amanhã · " : "";
    return prefixo + (prefixo ? r.charAt(0).toLowerCase() + r.slice(1) : r);
  };

  return (
    <div className="space-y-5">
      {dias.length === 0 ? (
        <p className="max-sm:border-t max-sm:border-dashed max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:border sm:border-dashed sm:px-4 sm:py-3 text-sm text-muted-foreground">
          Semana vazia por aqui. Nada nas duplas que você supervisiona
          nem no calendário do programa.
        </p>
      ) : (
        dias.map((dia) => (
          <section key={dia} aria-label={rotulo(dia)}>
            <h3 className="text-sm font-semibold">{rotulo(dia)}</h3>
            <ul className="mt-2 space-y-2">
              {gruposDia.get(dia)!.map((item) => (
                <LinhaConsolidada
                  key={item.id}
                  item={item}
                  dupla={
                    item.duplaId != null
                      ? duplasPorId.get(item.duplaId)
                      : undefined
                  }
                  nudge={
                    item.duplaId != null &&
                    nudges[item.duplaId]?.tipo === "nudge"
                      ? nudges[item.duplaId]
                      : null
                  }
                  eventos={eventos}
                  meuNome={meuNome}
                  agora={agora}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function LinhaConsolidada({
  item,
  dupla,
  nudge,
  eventos,
  meuNome,
  agora,
}: {
  item: ItemConsolidado;
  dupla: Dupla | undefined;
  nudge: Interacao | null;
  eventos: CicloEvento[];
  meuNome: string;
  agora: Date;
}) {
  const Icone = ICONE_TIPO[item.tipo];
  const lembrete =
    item.tipo === "a_agendar" && dupla
      ? lembreteDaDupla(dupla, "sem_data", eventos, meuNome, agora)
      : null;
  return (
    <li>
      <article
        className={cn(
          "max-sm:border-t max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:border sm:bg-card sm:px-4 sm:py-3",
          // convidado/a_agendar: tracejada é o único marcador — "só
          // acompanhamento" é info, não alerta (warn mentia urgência)
          (item.convidado || item.tipo === "a_agendar") && "border-dashed"
        )}
      >
        <div className="flex gap-3">
          <div className="w-12 shrink-0 pt-0.5 text-right">
            <span className="block text-sm font-semibold tabular-nums">
              {/* inicio é ISO instante (encontro) ou "YYYY-MM-DD" (oficial,
                  a_agendar — sem hora honesta pra mostrar) */}
              {item.inicio.includes("T")
                ? fmtHoraMin
                    .format(new Date(item.inicio))
                    .replace(":", "h")
                    .replace(/h00$/, "h")
                : "—"}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-muted-foreground">
              <Icone size={13} aria-hidden className="shrink-0" />
              {ROTULO_TIPO[item.tipo]}
              {item.pill && <PillTurma turma={item.pill} />}
            </p>
            <h3 className="mt-0.5 text-sm font-semibold leading-snug">
              {item.titulo}
            </h3>
            {item.detalhe && (
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                {item.detalhe}
              </p>
            )}
            {item.convidado ? (
              <p className="mt-1.5">
                <Tag tom="info">
                  <Eye size={11} aria-hidden />
                  só acompanhamento
                </Tag>
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {item.tipo === "encontro" && item.href && (
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold text-foreground/80 transition-colors hover:bg-muted hover:text-foreground md:pointer-fine:min-h-8"
                  >
                    Ver ficha ›
                  </Link>
                )}
                {lembrete && item.duplaId && dupla && (
                  <DuplaWaAcao
                    duplaId={item.duplaId}
                    destNome={
                      dupla.mentor?.nome_social ||
                      dupla.mentor?.nome ||
                      "mentor"
                    }
                    telefone={dupla.mentor?.whatsapp ?? null}
                    mensagem={lembrete.corpo}
                    destinatarios={{
                      // a pendência é do mentor; o jovem recebe o check-in
                      // neutro, nunca a cobrança operacional
                      padrao: "mentor",
                      mentor: {
                        nome:
                          dupla.mentor?.nome_social ||
                          dupla.mentor?.nome ||
                          "mentor",
                        telefone: dupla.mentor?.whatsapp ?? null,
                        mensagem: lembrete.corpo,
                      },
                      mentorado: {
                        nome:
                          dupla.mentorado?.nome_social ||
                          dupla.mentorado?.nome ||
                          "Jovem",
                        telefone: dupla.mentorado?.whatsapp ?? null,
                        mensagem:
                          msgsContato({
                            eu: meuNome,
                            mentorNome: (
                              dupla.mentor?.nome_social ||
                              dupla.mentor?.nome ||
                              ""
                            ).split(" ")[0],
                            mentoradoNome:
                              dupla.mentorado?.nome_social ||
                              dupla.mentorado?.nome ||
                              "Jovem",
                          }).mentorado ?? "",
                      },
                    }}
                    nudge={{
                      destino: "mentor",
                      titulo: lembrete.titulo,
                      href:
                        item.href ??
                        lembrete.href ??
                        `/duplas/${item.duplaId}`,
                      bloqueadoAte: lembreteBloqueadoAte(nudge, agora),
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    </li>
  );
}
