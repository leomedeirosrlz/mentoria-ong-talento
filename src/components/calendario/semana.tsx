"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  cruzamentoDisponibilidadeHora,
  periodosNoDia,
  JANELA_PERIODO,
  diaSemanaDe,
  type AlvoAgendamento,
} from "@/lib/ciclo";
import { dataExtenso, horaDe, minutosDe, numeroDoDia, SEMANA_CURTA, diaDaSemana } from "@/lib/calendario/datas";
import { rotuloNumeros, rotuloOficial, type ItemAgenda, type Oficial } from "@/lib/calendario/modelo";
import type { Disponibilidade, Dupla } from "@/lib/types";
import { cn } from "@/lib/utils";
import { comQuem, primeiroNome, type CtxCalendario } from "./contexto";
import { ESTADO_ESCRITO } from "./item-encontro";

const HORA_PX = 48;

type Props = {
  dias: string[];
  itens: Map<string, ItemAgenda[]>;
  oficiais: Map<string, Oficial[]>;
  ctx: CtxCalendario;
  /** grades dos dois lados; null = horários livres desligados */
  dispo: { mentor: Disponibilidade | null; jovens: (Disponibilidade | null | undefined)[] } | null;
  agendaveis: Dupla[];
  alvos: Map<string, AlvoAgendamento>;
  abrirDia: (dia: string) => void;
};

const tituloOficial = (o: Oficial, ctx: CtxCalendario) => rotuloOficial(o, ctx.variasTurmas);

export function Semana(p: Props) {
  return (
    <>
      <div className="hidden md:block">{p.ctx.ehMentor ? <Grade {...p} /> : <Colunas {...p} />}</div>
      <div className="md:hidden">
        <Lista {...p} />
      </div>
    </>
  );
}

function Lista({ dias, itens, oficiais, ctx, abrirDia }: Props) {
  const comAlgo = dias.filter((d) => itens.has(d) || oficiais.has(d));
  if (!comAlgo.length) return <p className="py-3 text-sm text-muted-foreground">Nada nesta semana.</p>;
  return (
    <ul className="divide-y divide-border/60">
      {comAlgo.map((d) => (
        <li key={d} className="py-2">
          <button
            type="button"
            onClick={() => abrirDia(d)}
            className="block min-h-11 w-full cursor-pointer rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="block text-sm font-semibold">
              {dataExtenso(d)}
              {d === ctx.hoje && <span className="font-normal text-muted-foreground"> · hoje</span>}
            </span>
            {(itens.get(d) ?? []).map((i) => (
              <span key={i.id} className="mt-1 block text-sm">
                <span className="tabular-nums">{horaDe(i.instante)}</span> {comQuem(i.dupla, ctx.ehMentor)}
                <span className={cn("text-xs", ESTADO_ESCRITO[i.estado].cor)}> · {ESTADO_ESCRITO[i.estado].texto}</span>
              </span>
            ))}
            {(oficiais.get(d) ?? []).map((o) => (
              <span key={o.id} className="mt-1 block text-xs text-muted-foreground">
                {tituloOficial(o, ctx)}
              </span>
            ))}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Cabecalho({ dias, oficiais, ctx, abrirDia }: Props) {
  return (
    <>
      {dias.map((d) => (
        <div key={d} className="min-w-0 border-l border-border/60 px-1 pb-1">
          <button
            type="button"
            onClick={() => abrirDia(d)}
            aria-label={`Abrir ${dataExtenso(d)}`}
            aria-current={d === ctx.hoje ? "date" : undefined}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="text-muted-foreground">{SEMANA_CURTA[diaDaSemana(d)]}</span>
            <span
              className={cn(
                "grid size-6 place-items-center rounded-full text-sm tabular-nums",
                d === ctx.hoje && "bg-foreground font-semibold text-background"
              )}
            >
              {numeroDoDia(d)}
            </span>
          </button>
          {(oficiais.get(d) ?? []).map((o) => (
            <span key={o.id} title={o.evento.titulo} className="mt-0.5 line-clamp-2 block rounded bg-muted px-1 text-[11px] leading-4 text-muted-foreground">
              {tituloOficial(o, ctx)}
            </span>
          ))}
        </div>
      ))}
    </>
  );
}

/** Semana da equipe: muitas duplas no mesmo horário, então empilha em ordem. */
function Colunas(p: Props) {
  return (
    <div className="grid grid-cols-7">
      <Cabecalho {...p} />
      {p.dias.map((d) => (
        <ul key={d} className="min-h-40 space-y-1 border-t border-l border-border/60 p-1">
          {(p.itens.get(d) ?? []).map((i) => (
            <li key={i.id}>
              <Bloco item={i} ctx={p.ctx} onClick={() => p.abrirDia(d)} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

function Bloco({
  item,
  ctx,
  onClick,
  className,
  style,
}: {
  item: ItemAgenda;
  ctx: CtxCalendario;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const classes = cn(
    "block w-full min-w-0 overflow-hidden rounded-md bg-(--tecla-fundo) px-1.5 py-0.5 text-left text-xs leading-4 shadow-[var(--shadow-border)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    item.estado === "pendente" && "bg-[var(--warn-bg)] text-[var(--warn-text)]",
    className
  );
  const conteudo = (
    <>
      <span className="block truncate">
        {horaDe(item.instante)} {comQuem(item.dupla, ctx.ehMentor)}
      </span>
      <span className="block truncate text-[11px]">{ESTADO_ESCRITO[item.estado].texto.toLowerCase()}</span>
    </>
  );
  const titulo = `${rotuloNumeros(item.numeros)} · ${ESTADO_ESCRITO[item.estado].texto}`;
  if (onClick)
    return (
      <button type="button" title={titulo} onClick={onClick} className={cn(classes, "cursor-pointer")} style={style}>
        {conteudo}
      </button>
    );
  return (
    <Link
      href={`/duplas/${item.dupla.id}${item.estado === "pendente" ? `/registrar/${item.encontro.id}` : ""}`}
      prefetch={false}
      title={titulo}
      className={classes}
      style={style}
    >
      {conteudo}
    </Link>
  );
}

/** Semana do mentor: horas na lateral, e tocar no vazio marca. */
function Grade(p: Props) {
  const { dias, itens, ctx, dispo, agendaveis, alvos } = p;
  const [slot, setSlot] = useState<{ duplaId: string; sugerido: string } | null>(null);

  const marcados = dias.flatMap((d) => (itens.get(d) ?? []).map((i) => minutosDe(i.instante)));
  const horaIni = Math.min(8, ...marcados.map((m) => Math.floor(m / 60)));
  const horaFim = Math.max(22, ...marcados.map((m) => Math.floor(m / 60) + 1));
  const altura = (horaFim - horaIni) * HORA_PX;
  const px = (min: number) => ((min - horaIni * 60) / 60) * HORA_PX;

  const dupla = slot ? agendaveis.find((d) => d.id === slot.duplaId) : null;
  const alvo = dupla ? alvos.get(dupla.id) : null;

  return (
    <>
      <div className="grid grid-cols-[2.5rem_repeat(7,minmax(0,1fr))]">
        <span aria-hidden />
        <Cabecalho {...p} />
        <div aria-hidden className="relative border-t border-border/60" style={{ height: altura }}>
          {Array.from({ length: horaFim - horaIni - 1 }, (_, i) => horaIni + 1 + i).map((h) => (
            <span
              key={h}
              className="absolute right-1 -translate-y-1/2 text-[11px] text-muted-foreground"
              style={{ top: (h - horaIni) * HORA_PX }}
            >
              {h}h
            </span>
          ))}
        </div>
        {dias.map((d) => (
          <Coluna
            key={d}
            dia={d}
            horaIni={horaIni}
            horaFim={horaFim}
            px={px}
            itens={itens.get(d) ?? []}
            ctx={ctx}
            dispo={dispo}
            agendaveis={agendaveis}
            temAlvo={(id) => alvos.get(id)?.encontroAlvo != null}
            onAgendar={(duplaId, sugerido) => setSlot({ duplaId, sugerido })}
          />
        ))}
      </div>
      {dupla && alvo && slot && (
        <AgendarEncontroDialog
          key={`${dupla.id}:${slot.sugerido}`}
          open
          trigger={null}
          onOpenChange={(o) => {
            if (!o) setSlot(null);
          }}
          duplaId={dupla.id}
          numero={alvo.proximoNumero}
          atual={alvo.encontroAlvo}
          sugerido={slot.sugerido}
          proposta={alvo.encontroAlvo ? slot.sugerido : undefined}
          piso={dupla.iniciada_em ?? undefined}
          jovemNome={primeiroNome(dupla.mentorado)}
          rotulo={dupla.trilha === "especialista" ? "sessão de especialista" : undefined}
        />
      )}
    </>
  );
}

/** Encontros sobrepostos dividem a largura da coluna. */
function emFaixas(itens: ItemAgenda[]) {
  const fins: number[] = [];
  const blocos = itens.map((item) => {
    const ini = minutosDe(item.instante);
    const fim = ini + (item.encontro.duracao_min || 60);
    let faixa = fins.findIndex((f) => f <= ini);
    if (faixa === -1) faixa = fins.length;
    fins[faixa] = fim;
    return { item, ini, fim, faixa };
  });
  return { blocos, faixas: Math.max(1, fins.length) };
}

function Coluna({
  dia,
  horaIni,
  horaFim,
  px,
  itens,
  ctx,
  dispo,
  agendaveis,
  temAlvo,
  onAgendar,
}: {
  dia: string;
  horaIni: number;
  horaFim: number;
  px: (min: number) => number;
  itens: ItemAgenda[];
  ctx: CtxCalendario;
  dispo: Props["dispo"];
  agendaveis: Dupla[];
  temAlvo: (duplaId: string) => boolean;
  onAgendar: (duplaId: string, sugerido: string) => void;
}) {
  const altura = (horaFim - horaIni) * HORA_PX;
  const dow = diaSemanaDe(dia);
  const limitar = (min: number) => Math.min(Math.max(min, horaIni * 60), horaFim * 60 - 30);
  const escrito = (min: number) =>
    `${dia}T${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const periodos = dispo ? periodosNoDia(dispo.mentor, dow) : [];
  // o teclado não tem posição: cai no começo do período livre, senão às 19h
  const padrao = escrito(limitar((periodos.length ? JANELA_PERIODO[periodos[0]][0] : 19) * 60));
  const slot = useRef(padrao);
  const capturar = (e: { detail: number; nativeEvent: { offsetY: number } }) => {
    const min = horaIni * 60 + (e.nativeEvent.offsetY / altura) * (horaFim - horaIni) * 60;
    slot.current = e.detail === 0 ? padrao : escrito(limitar(Math.round(min / 30) * 30));
  };
  const rotulo = `Agendar encontro: ${dataExtenso(dia)}`;
  const fundo = "absolute inset-0 cursor-pointer hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none";
  const { blocos, faixas } = emFaixas(itens);

  return (
    <div role="group" aria-label={dataExtenso(dia)} className="relative border-t border-l border-border/60" style={{ height: altura }}>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HORA_PX - 1}px, var(--border) ${HORA_PX - 1}px ${HORA_PX}px)`,
        }}
      />
      {dispo &&
        Array.from({ length: horaFim - horaIni }, (_, i) => horaIni + i).map((h) => {
          const tinta = cruzamentoDisponibilidadeHora(dispo.mentor, dispo.jovens, dow, h);
          if (tinta === "nenhum") return null;
          return (
            <span
              key={h}
              aria-hidden
              data-tinta={tinta}
              className={cn(
                "pointer-events-none absolute inset-x-0",
                tinta === "ambos" ? "bg-[var(--ok)]/15" : "bg-muted-foreground/8"
              )}
              style={{ top: (h - horaIni) * HORA_PX, height: HORA_PX }}
            />
          );
        })}
      {agendaveis.length === 1 && (
        <button
          type="button"
          aria-label={rotulo}
          className={fundo}
          onClick={(e) => {
            capturar(e);
            onAgendar(agendaveis[0].id, slot.current);
          }}
        />
      )}
      {agendaveis.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={rotulo} onClick={capturar} className={fundo} />
          <DropdownMenuContent className="w-auto min-w-48">
            {agendaveis.map((d) => (
              <DropdownMenuItem key={d.id} onClick={() => onAgendar(d.id, slot.current)}>
                {temAlvo(d.id) ? "Remarcar com" : "Agendar com"} {primeiroNome(d.mentorado)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {blocos.map(({ item, ini, fim, faixa }) => (
        <Bloco
          key={item.id}
          item={item}
          ctx={ctx}
          className="absolute"
          style={{
            top: px(ini),
            height: Math.max(Math.min(px(fim), altura) - px(ini), 34),
            left: `calc(${(faixa / faixas) * 100}% + 1px)`,
            width: `calc(${100 / faixas}% - 3px)`,
          }}
        />
      ))}
    </div>
  );
}
