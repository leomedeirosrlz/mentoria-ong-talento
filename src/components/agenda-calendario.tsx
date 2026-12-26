"use client";

import { useMemo, useState } from "react";
import { CaretLeft, CaretRight, DotsThree } from "@phosphor-icons/react";
import { Ciclo } from "@/components/calendario/ciclo";
import { Dia } from "@/components/calendario/dia";
import { Etapas } from "@/components/calendario/etapas";
import { Mes } from "@/components/calendario/mes";
import { Semana } from "@/components/calendario/semana";
import { primeiroNome, type CtxCalendario } from "@/components/calendario/contexto";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Mais } from "@/components/ui/mais";
import {
  alvoAgendamento,
  cronogramaVigente,
  cronogramasOpcoes,
  encontrosComRegularizacao,
  passosDaTrilha,
  type AlvoAgendamento,
  type PassoGuia,
} from "@/lib/ciclo";
import {
  dataCurta,
  mesIndice,
  primeiroDoMes,
  semanaDe,
  somarDias,
  tituloMes,
  ultimoDoMes,
} from "@/lib/calendario/datas";
import {
  atrasados,
  itensDasDuplas,
  limitesDeMes,
  livresNoDia,
  oficiais,
  oficiaisPorDia,
  porDia,
  proximoItem,
  remarcados,
} from "@/lib/calendario/modelo";
import type { MentorChamada } from "@/lib/queries-presenca";
import { temPapel } from "@/lib/types";
import type {
  AppRole,
  CicloEvento,
  Cronograma,
  Disponibilidade,
  Dupla,
  EspecialistaEvento,
  Material,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type Visao = "mes" | "semana" | "dia" | "ciclo";
const ROTULO_ID = "agenda-mes-rotulo";

export function AgendaCalendario({
  eventos,
  cronogramas = [],
  espEventos = [],
  materiais = [],
  hoje,
  diaInicial,
  janelaInicial = null,
  duplas: duplasBrutas,
  role,
  papeis = null,
  autorNome,
  mentores = [],
  presencas = {},
  mentorDisponibilidade,
}: {
  eventos: CicloEvento[];
  cronogramas?: Cronograma[];
  /** passos da trilha especialista, que não tem data no calendário */
  espEventos?: EspecialistaEvento[];
  /** já filtrados pela audiência de quem vê */
  materiais?: Material[];
  hoje: string;
  /** ?dia= da URL; sem ele a tela abre em hoje */
  diaInicial: string | null;
  /** ?jw= da URL */
  janelaInicial?: "semana" | "mes" | "ciclo" | null;
  duplas: Dupla[];
  role: AppRole | null;
  papeis?: AppRole[] | null;
  /** assina as mensagens de WhatsApp */
  autorNome?: string;
  /** chamada de formação: só vem preenchida pra coordenação */
  mentores?: MentorChamada[];
  presencas?: Record<string, Record<string, boolean>>;
  /** grade do mentor; `undefined` = a tela não oferece horários livres */
  mentorDisponibilidade?: Disponibilidade | null;
}) {
  const equipe = role === "coordenacao" || role === "supervisor";
  // quem é equipe e também mentor vê aqui a superfície de equipe
  const ehMentor =
    !equipe &&
    (temPapel({ role, papeis }, "mentor_dpp") || temPapel({ role, papeis }, "mentor_especialista"));

  const duplas = useMemo(
    () =>
      duplasBrutas.map((d) => {
        if (d.trilha === "especialista") return d;
        const encontros = encontrosComRegularizacao(d);
        return encontros === d.encontros ? d : { ...d, encontros };
      }),
    [duplasBrutas]
  );

  // o mentor vê as turmas das próprias duplas; a equipe, as do contexto
  const turmas = useMemo(() => {
    const publicados = cronogramasOpcoes(cronogramas).filter((c) => c.status !== "rascunho");
    const todos = publicados.length ? publicados : cronogramasOpcoes(cronogramas);
    if (!ehMentor) return todos;
    const meus = new Set(
      duplas.filter((d) => d.status === "ativa" && d.trilha !== "especialista").map((d) => d.cronograma_id)
    );
    const dasDuplas = todos.filter((c) => meus.has(c.id));
    if (dasDuplas.length) return dasDuplas;
    const vigente = cronogramaVigente(todos, new Date(`${hoje}T12:00:00`));
    return vigente ? [vigente] : todos;
  }, [cronogramas, duplas, ehMentor, hoje]);

  const eventosDaTela = useMemo(() => {
    if (!turmas.length) return eventos;
    const ids = new Set(turmas.map((c) => c.id));
    return eventos.filter((e) => ids.has(e.cronograma_id));
  }, [eventos, turmas]);

  const [agoraMs] = useState(() => Date.now());
  const itens = useMemo(() => itensDasDuplas(duplas, agoraMs), [duplas, agoraMs]);
  const itensPorDia = useMemo(() => porDia(itens), [itens]);
  const rastros = useMemo(() => remarcados(duplas), [duplas]);
  const rastrosPorDia = useMemo(() => porDia(rastros.lista), [rastros]);
  const lista = useMemo(() => oficiais(eventosDaTela, turmas), [eventosDaTela, turmas]);
  const oficiaisDoDia = useMemo(() => oficiaisPorDia(lista), [lista]);

  const [minMes, maxMes] = limitesDeMes([...oficiaisDoDia.keys(), ...itens.map((i) => i.dia)], hoje);
  const dentro = (dia: string) => mesIndice(dia) >= minMes && mesIndice(dia) <= maxMes;

  const [selecionado, setSelecionado] = useState(diaInicial ?? hoje);
  const [visao, setVisao] = useState<Visao>(
    janelaInicial === "ciclo" && !equipe ? "mes" : (janelaInicial ?? "mes")
  );
  const [etapasAbertas, setEtapasAbertas] = useState(false);
  const [mostrarLivres, setMostrarLivres] = useState(false);

  function ir(dia: string) {
    if (!dentro(dia)) return;
    setSelecionado(dia);
  }

  /** No mês novo: hoje, senão o primeiro dia que tem alguma coisa. */
  function diaDoMes(mes: number) {
    if (mes === mesIndice(hoje)) return hoje;
    const comAlgo = [...itensPorDia.keys(), ...oficiaisDoDia.keys()]
      .filter((d) => mesIndice(d) === mes)
      .sort();
    return comAlgo[0] ?? primeiroDoMes(mes);
  }

  const semana = semanaDe(selecionado);
  const mes = mesIndice(selecionado);
  const passo = (n: 1 | -1) =>
    visao === "dia" ? somarDias(selecionado, n) : visao === "semana" ? somarDias(selecionado, 7 * n) : diaDoMes(mes + n);
  const podeIr = (n: 1 | -1) => {
    if (visao === "mes") return n < 0 ? mes > minMes : mes < maxMes;
    const alvo = somarDias(selecionado, n * (visao === "semana" ? 7 : 1));
    return alvo >= primeiroDoMes(minMes) && alvo <= ultimoDoMes(maxMes);
  };
  const foraDeHoje =
    visao === "mes" ? mes !== mesIndice(hoje) || selecionado !== hoje : visao === "semana" ? !semana.includes(hoje) : selecionado !== hoje;
  const unidade = visao === "dia" ? ["Dia anterior", "Próximo dia"] : visao === "semana" ? ["Semana anterior", "Próxima semana"] : ["Mês anterior", "Próximo mês"];
  const titulo =
    visao === "dia"
      ? dataCurta(selecionado)
      : visao === "semana"
        ? `${dataCurta(semana[0]).slice(4)} a ${dataCurta(semana[6]).slice(4)}`
        : visao === "ciclo"
          ? "Cobertura do ciclo"
          : tituloMes(mes, hoje);

  const proximo = proximoItem(itens, agoraMs);
  const semRegistro = atrasados(itens);
  // uma pessoa só: o nome responde "de quem" sem abrir nada
  const quemDeve =
    new Set(semRegistro.map((i) => i.dupla.id)).size === 1 ? primeiroNome(semRegistro[0].dupla.mentorado) : null;

  const jovens = duplas.filter((d) => d.status === "ativa" && d.trilha !== "especialista");
  const temGrade = mentorDisponibilidade !== undefined;
  const livres =
    temGrade && mostrarLivres
      ? (dia: string) =>
          livresNoDia(
            mentorDisponibilidade,
            jovens.map((d) => ({ nome: primeiroNome(d.mentorado), disp: d.mentorado?.disponibilidade })),
            dia
          )
      : null;

  const alvos = useMemo(() => {
    const mapa = new Map<string, AlvoAgendamento>();
    if (!ehMentor) return mapa;
    const base = new Date(`${hoje}T12:00:00`);
    for (const d of duplas) if (d.status === "ativa") mapa.set(d.id, alvoAgendamento(d, eventos, base));
    return mapa;
  }, [ehMentor, duplas, eventos, hoje]);
  const agendaveis = duplas.filter((d) => {
    const alvo = alvos.get(d.id);
    if (!alvo || alvo.suprimirCtaOperacional) return false;
    // a sessão de especialista nasce de pedido aceito, não do calendário
    return d.trilha !== "especialista" || alvo.encontroAlvo != null;
  });

  const materiaisPorNumero = useMemo(() => {
    const mapa = new Map<number, Material[]>();
    for (const m of materiais)
      if (m.encontro_num != null) mapa.set(m.encontro_num, [...(mapa.get(m.encontro_num) ?? []), m]);
    return mapa;
  }, [materiais]);

  const oficialDe = (dupla: Dupla, numero: number) =>
    dupla.trilha === "especialista"
      ? null
      : (eventos.find((e) => e.tipo === "encontro" && e.numero === numero && e.cronograma_id === dupla.cronograma_id) ?? null);

  const passoDe = (dupla: Dupla, numero: number): PassoGuia | null => {
    const passos =
      dupla.trilha === "especialista"
        ? passosDaTrilha("especialista", [], espEventos)
        : passosDaTrilha("dpp", eventos.filter((e) => e.tipo === "encontro" && e.cronograma_id === dupla.cronograma_id), []);
    return passos.find((p) => p.numero === numero) ?? null;
  };

  const ctx: CtxCalendario = {
    ehMentor,
    ehCoord: role === "coordenacao",
    hoje,
    agoraMs,
    autorNome,
    variasTurmas: new Set(turmas.map((c) => c.turma)).size > 1,
    materiaisPorNumero,
    passoDe,
    oficialDe,
  };

  const etapas = [
    ...new Map(
      eventosDaTela
        .filter((e) => e.tipo === "etapa_preparacao")
        .sort((a, b) => a.ordem - b.ordem)
        .map((e) => [`${e.titulo}|${e.data}|${e.status}`, e])
    ).values(),
  ];
  const turmaDaEtapa =
    new Set(etapas.map((e) => e.cronograma_id)).size > 1
      ? (e: CicloEvento) => cronogramas.find((c) => c.id === e.cronograma_id)?.turma
      : undefined;
  const etapasFeitas = etapas.filter((e) => e.status === "concluida").length;
  const etapasPendentes = etapasFeitas < etapas.length;

  const avisoData = rastros.dataInvalida || duplas.some((d) => d.encontros.some((e) => e.data_hora != null && !Number.isFinite(Date.parse(e.data_hora)))) ? (
    <p role="status" className="py-2 text-sm text-muted-foreground">
      Há encontros ou remarcações com data inválida. Confira a ficha da dupla.
    </p>
  ) : null;
  if (eventosDaTela.length === 0) return avisoData;

  const escolhas = [
    ...(equipe ? [{ rotulo: "Cobertura do ciclo", agir: () => setVisao("ciclo") }] : []),
    ...(etapas.length && !etapasPendentes ? [{ rotulo: "Etapas de preparação", agir: () => setEtapasAbertas(true) }] : []),
  ];
  const painel = (comTitulo = true) => (
    <Dia
      dia={selecionado}
      itens={itensPorDia.get(selecionado) ?? []}
      oficiais={oficiaisDoDia.get(selecionado) ?? []}
      remarcados={rastrosPorDia.get(selecionado) ?? []}
      proximo={proximo}
      livre={livres?.(selecionado)?.frase ?? null}
      ctx={ctx}
      duplas={duplas}
      alvos={alvos}
      mentores={mentores}
      presencas={presencas}
      irPara={ir}
      comTitulo={comTitulo}
    />
  );
  const cartao = "rounded-xl bg-card p-3 shadow-[var(--shadow-border)] sm:p-4";

  return (
    <div className="space-y-3">
      {avisoData}
      <div className="flex flex-wrap items-center gap-2">
        {visao === "ciclo" ? (
          <>
            <Button variant="outline" size="sm" onClick={() => setVisao("mes")}>
              <CaretLeft aria-hidden />
              Calendário
            </Button>
            <h2 id={ROTULO_ID} className="text-lg font-semibold tracking-tight">
              {titulo}
            </h2>
          </>
        ) : (
          <div className="flex items-center">
            <Button variant="ghost" size="icon" aria-label={unidade[0]} disabled={!podeIr(-1)} onClick={() => ir(passo(-1))}>
              <CaretLeft aria-hidden />
            </Button>
            <h2 id={ROTULO_ID} aria-live="polite" className={cn("text-center font-semibold tracking-tight", visao === "mes" ? "min-w-36 text-[1.625rem]" : "min-w-32 text-lg")}>
              {titulo}
            </h2>
            <Button variant="ghost" size="icon" aria-label={unidade[1]} disabled={!podeIr(1)} onClick={() => ir(passo(1))}>
              <CaretRight aria-hidden />
            </Button>
          </div>
        )}
        {visao !== "ciclo" && foraDeHoje && (
          <Button variant="outline" size="sm" onClick={() => ir(hoje)}>
            Hoje
          </Button>
        )}
        {visao !== "ciclo" && semRegistro.length > 0 && (
          <button
            type="button"
            onClick={() => {
              // cada toque leva ao próximo dia atrasado e volta ao começo
              const alvo = semRegistro.find((i) => i.dia > selecionado) ?? semRegistro[0];
              ir(alvo.dia);
              if (visao === "semana") setVisao("dia");
            }}
            className="order-2 flex min-h-11 min-w-0 basis-32 grow cursor-pointer items-center rounded-lg px-1 text-left text-sm leading-tight sm:grow-0 sm:basis-auto text-[var(--warn-text)] underline decoration-current/40 underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:order-none md:pointer-fine:min-h-8"
          >
            {quemDeve ? `${quemDeve}: ${semRegistro.length} sem registro` : `${semRegistro.length} sem registro`}
          </button>
        )}
        {visao !== "ciclo" && (
          <fieldset className="order-3 ms-auto flex gap-1 rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)] sm:order-none">
            <legend className="sr-only">Visão do calendário</legend>
            {(
              [
                ["mes", "Mês"],
                ["semana", "Semana"],
                ["dia", "Dia"],
              ] as const
            ).map(([v, rotulo]) => (
              <label
                key={v}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring md:pointer-fine:min-h-8",
                  visao === v ? "bg-(--tecla-fundo) font-semibold shadow-[var(--tecla)]" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <input type="radio" name="agenda-visao" value={v} checked={visao === v} onChange={() => setVisao(v)} className="sr-only" />
                {rotulo}
              </label>
            ))}
          </fieldset>
        )}
        {escolhas.length > 0 && (
          <div className="order-1 ms-auto sm:order-none sm:ms-0">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label="Mais opções do calendário">
                    <DotsThree aria-hidden weight="bold" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-auto min-w-52">
                {escolhas.map((e) => (
                  <DropdownMenuItem key={e.rotulo} onClick={e.agir}>
                    {e.rotulo}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {etapas.length > 0 && etapasPendentes && (
        <Mais rotulo="Etapas de preparação" resumo={`${etapasFeitas} de ${etapas.length} concluídas`}>
          <Etapas etapas={etapas} turmaDe={turmaDaEtapa} />
        </Mais>
      )}

      {visao === "mes" && (
        <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-4 lg:space-y-0">
          <div className="rounded-xl bg-card px-1 pb-1 shadow-[var(--shadow-border)]">
            <Mes
              mes={mes}
              selecionado={selecionado}
              hoje={hoje}
              itens={itensPorDia}
              oficiais={oficiaisDoDia}
              remarcados={rastrosPorDia}
              proximoId={proximo?.id ?? null}
              ehMentor={ehMentor}
              variasTurmas={ctx.variasTurmas}
              livres={livres}
              onSelecionar={ir}
              rotuloId={ROTULO_ID}
            />
            {/* no computador a etiqueta se explica; o ponto do celular não */}
            <p className="flex flex-wrap justify-center gap-x-2.5 border-t border-border/60 py-1.5 text-xs text-muted-foreground sm:hidden">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full ring-2 ring-inset ring-foreground" />
                agendado
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full bg-[var(--warn)]" />
                falta registrar
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full bg-[var(--ok)]" />
                registrado
              </span>
            </p>
          </div>
          <section aria-label="Detalhe do dia selecionado" className={cartao}>
            {painel()}
          </section>
        </div>
      )}
      {visao === "semana" && (
        <div className={cartao}>
          <Semana
            dias={semana}
            itens={itensPorDia}
            oficiais={oficiaisDoDia}
            ctx={ctx}
            dispo={
              temGrade && mostrarLivres
                ? { mentor: mentorDisponibilidade, jovens: jovens.map((d) => d.mentorado?.disponibilidade) }
                : null
            }
            agendaveis={agendaveis}
            alvos={alvos}
            abrirDia={(dia) => {
              ir(dia);
              setVisao("dia");
            }}
          />
        </div>
      )}
      {visao === "dia" && (
        <section aria-label="Detalhe do dia selecionado" className={cn(cartao, "max-w-2xl")}>
          {painel()}
        </section>
      )}
      {visao === "ciclo" && (
        <div className={cartao}>
          <Ciclo
            eventos={eventosDaTela}
            cronogramas={turmas}
            duplas={duplas}
            hoje={hoje}
            agoraMs={agoraMs}
            abrirSemana={(dia) => {
              ir(dia);
              setVisao("semana");
            }}
          />
        </div>
      )}

      {temGrade && (visao === "mes" || visao === "semana") && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mostrarLivres}
            onChange={(e) => setMostrarLivres(e.target.checked)}
            className="size-5 accent-[var(--brand-lime)]"
          />
          Mostrar horários livres
        </label>
      )}

      <Dialog open={etapasAbertas} onOpenChange={setEtapasAbertas}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Etapas de preparação</DialogTitle>
          </DialogHeader>
          <Etapas etapas={etapas} turmaDe={turmaDaEtapa} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
