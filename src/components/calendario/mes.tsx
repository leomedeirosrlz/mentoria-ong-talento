"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { Check } from "@phosphor-icons/react";
import {
  dataExtenso,
  diaDaSemana,
  horaCurta,
  horaDe,
  mesIndice,
  numeroDoDia,
  SEMANA_CURTA,
  SEMANA_LONGA,
  semanasDoMes,
  somarDias,
} from "@/lib/calendario/datas";
import { rotuloOficial, type ItemAgenda, type Oficial, type Remarcado } from "@/lib/calendario/modelo";
import { turmaCurta } from "@/lib/turma";
import { cn } from "@/lib/utils";
import { comQuem } from "./contexto";

export type Livres = (dia: string) => { ambos: boolean; frase: string } | null;

type Props = {
  mes: number;
  selecionado: string;
  hoje: string;
  itens: Map<string, ItemAgenda[]>;
  oficiais: Map<string, Oficial[]>;
  remarcados: Map<string, Remarcado[]>;
  proximoId: string | null;
  ehMentor: boolean;
  variasTurmas: boolean;
  livres: Livres | null;
  onSelecionar: (dia: string) => void;
  rotuloId: string;
};

const PALAVRA: Record<ItemAgenda["estado"], string> = {
  agendado: "agendado",
  pendente: "falta registrar",
  registrado: "registrado",
  regularizado: "regularizado por resumo",
  nao_aconteceu: "não aconteceu",
};

/** Cabem quatro linhas de etiqueta na célula; o que passar vira "+N". */
const LINHAS = 4;

export function Mes(p: Props) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const focar = useRef<string | null>(null);
  useEffect(() => {
    if (!focar.current) return;
    refs.current.get(focar.current)?.focus();
    focar.current = null;
  });

  function tecla(e: KeyboardEvent, dia: string) {
    const passo: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -diaDaSemana(dia),
      End: 6 - diaDaSemana(dia),
    };
    if (!(e.key in passo)) return;
    e.preventDefault();
    const alvo = somarDias(dia, passo[e.key]);
    focar.current = alvo;
    p.onSelecionar(alvo);
  }

  return (
    <div role="grid" aria-labelledby={p.rotuloId}>
      <div role="row" className="grid grid-cols-7">
        {SEMANA_CURTA.map((d, i) => (
          <span key={d} role="columnheader" aria-label={SEMANA_LONGA[i]} className="py-1.5 text-center text-xs text-muted-foreground">
            {d}
          </span>
        ))}
      </div>
      {semanasDoMes(p.mes).map((semana, s) => {
        const emRecesso = semana.map(
          (d) => mesIndice(d) === p.mes && (p.oficiais.get(d) ?? []).some((o) => o.evento.tipo === "recesso")
        );
        return (
          <div role="row" key={s} className="grid grid-cols-7 border-t border-border/60">
            {semana.map((dia, c) => {
              if (mesIndice(dia) !== p.mes)
                return <div role="gridcell" key={dia} aria-hidden className="h-11 sm:h-26" />;
              return (
                <div role="gridcell" key={dia} className="min-w-0">
                  <Celula
                    {...p}
                    dia={dia}
                    recesso={emRecesso[c] ? (c === 0 || !emRecesso[c - 1] ? "inicio" : "meio") : null}
                    refBotao={(el) => {
                      if (el) refs.current.set(dia, el);
                      else refs.current.delete(dia);
                    }}
                    onTecla={(e) => tecla(e, dia)}
                  />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function rotuloFalado(p: Props, dia: string): string {
  const itens = p.itens.get(dia) ?? [];
  const partes = [dataExtenso(dia)];
  if (dia === p.hoje) partes.push("hoje");
  if (itens.length) {
    const contagem = new Map<string, number>();
    for (const i of itens) contagem.set(PALAVRA[i.estado], (contagem.get(PALAVRA[i.estado]) ?? 0) + 1);
    partes.push(
      `${itens.length} ${itens.length === 1 ? "encontro" : "encontros"}: ${
        itens.length <= 3
          ? itens.map((i) => `${horaDe(i.instante)} ${comQuem(i.dupla, p.ehMentor)}, ${PALAVRA[i.estado]}`).join("; ")
          : [...contagem].map(([palavra, n]) => `${n} ${palavra}`).join(", ")
      }`
    );
  }
  for (const o of p.oficiais.get(dia) ?? []) partes.push(rotuloOficial(o, p.variasTurmas));
  for (const r of p.remarcados.get(dia) ?? []) partes.push(`${r.encontro.numero}º encontro remarcado deste dia`);
  const livre = p.livres?.(dia);
  if (livre) partes.push(livre.frase);
  return partes.join(", ");
}

function Celula({
  dia,
  recesso,
  refBotao,
  onTecla,
  ...p
}: Props & {
  dia: string;
  recesso: "inicio" | "meio" | null;
  refBotao: (el: HTMLButtonElement | null) => void;
  onTecla: (e: KeyboardEvent) => void;
}) {
  const itens = p.itens.get(dia) ?? [];
  const oficiais = (p.oficiais.get(dia) ?? []).filter((o) => o.evento.tipo !== "recesso");
  const ehHoje = dia === p.hoje;
  const escolhido = dia === p.selecionado;
  const livre = p.livres?.(dia)?.ambos;

  return (
    <button
      ref={refBotao}
      type="button"
      tabIndex={escolhido ? 0 : -1}
      aria-pressed={escolhido}
      aria-current={ehHoje ? "date" : undefined}
      aria-label={rotuloFalado(p, dia)}
      onClick={() => p.onSelecionar(dia)}
      onKeyDown={onTecla}
      className={cn(
        "relative flex h-11 w-full min-w-0 cursor-pointer flex-col items-center overflow-hidden pt-0.5 text-left outline-none sm:h-26 sm:items-stretch sm:px-1",
        "hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        escolhido && "rounded-lg bg-muted ring-2 ring-foreground/50 ring-inset"
      )}
    >
      <span aria-hidden className="flex items-center justify-between gap-1">
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full text-sm tabular-nums",
            ehHoje ? "bg-foreground font-semibold text-background" : dia < p.hoje ? "text-muted-foreground" : "text-foreground"
          )}
        >
          {numeroDoDia(dia)}
        </span>
        {livre && (
          <span data-tinta="ambos" className="hidden text-[11px] text-[var(--ok-text)] sm:inline">
            livres
          </span>
        )}
      </span>
      {recesso && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-1.5 h-1.5 bg-muted-foreground/25 sm:static sm:-mx-1 sm:h-5 sm:bg-muted sm:px-1.5 sm:text-xs sm:leading-5 sm:text-muted-foreground"
        >
          <span className="hidden sm:inline">{recesso === "inicio" ? "Recesso" : "\u00a0"}</span>
        </span>
      )}
      <Pontos itens={itens} temOficial={oficiais.length > 0} livre={!!livre} />
      <span aria-hidden className="hidden min-h-0 flex-col gap-0.5 sm:flex">
        <Etiquetas
          itens={itens}
          oficiais={oficiais}
          ehMentor={p.ehMentor}
          variasTurmas={p.variasTurmas}
          proximoId={p.proximoId}
        />
      </span>
    </button>
  );
}

const PONTO: Record<ItemAgenda["estado"], string> = {
  agendado: "ring-2 ring-inset ring-foreground",
  pendente: "bg-[var(--warn)]",
  registrado: "bg-[var(--ok)]",
  regularizado: "bg-muted-foreground/60",
  nao_aconteceu: "bg-muted-foreground/60",
};

/** No celular o dia só pontua; a lista logo abaixo diz o resto. */
function Pontos({
  itens,
  temOficial,
  livre,
}: {
  itens: ItemAgenda[];
  temOficial: boolean;
  livre: boolean;
}) {
  // atrasado primeiro: entre três pontos ele não pode ficar de fora
  const ordem = [...itens].sort((a, b) => Number(b.estado === "pendente") - Number(a.estado === "pendente")).slice(0, 3);
  return (
    <span aria-hidden className="mt-0.5 flex items-center gap-1 sm:hidden">
      {ordem.map((i) => (
        <span key={i.id} className={cn("size-2 rounded-full", PONTO[i.estado])} />
      ))}
      {temOficial && ordem.length < 3 && <span className="size-1.5 rounded-[1px] bg-muted-foreground/60" />}
      {livre && <span data-tinta="ambos" className="h-1 w-2 rounded-full bg-[var(--ok)]/50" />}
    </span>
  );
}

function Etiquetas({
  itens,
  oficiais,
  ehMentor,
  variasTurmas,
  proximoId,
}: {
  itens: ItemAgenda[];
  oficiais: Oficial[];
  ehMentor: boolean;
  variasTurmas: boolean;
  proximoId: string | null;
}) {
  const fixas = oficiais.map((o) => {
    const e = o.evento;
    const texto =
      e.tipo === "encontro" && e.numero != null
        ? variasTurmas
          ? `${e.numero}º encontro ${o.turmas.map(turmaCurta).join(" e ")}`
          : `${e.numero}º encontro da turma`
        : e.tipo === "formacao"
          ? "Formação"
          : e.tipo === "evento_encerramento"
            ? "Encerramento"
            : e.titulo;
    // "2º encontro T2" cabe numa linha; com duas turmas ou sem o número da turma, em duas
    const duas = e.tipo === "encontro" && (!variasTurmas || o.turmas.length > 1);
    return {
      chave: o.id,
      linhas: duas ? 2 : 1,
      no: (
        <span
          className={cn(
            "shrink-0 rounded bg-muted px-1 text-[11px] leading-4 text-muted-foreground",
            duas ? "line-clamp-2" : "truncate"
          )}
          title={e.titulo}
        >
          {texto}
        </span>
      ),
    };
  });

  if (!ehMentor) {
    const semRegistro = itens.filter((i) => i.estado === "pendente").length;
    return (
      <>
        {itens.length > 0 && (
          <span className="px-1 text-xs leading-4">
            {itens.length} {itens.length === 1 ? "encontro" : "encontros"}
          </span>
        )}
        {semRegistro > 0 && (
          <span className="rounded bg-[var(--warn-bg)] px-1 text-[11px] leading-4 text-[var(--warn-text)]">
            {semRegistro} sem registro
          </span>
        )}
        {fixas.slice(0, 2).map((f) => (
          <span key={f.chave} className="contents">
            {f.no}
          </span>
        ))}
      </>
    );
  }

  const encontros = itens.map((i) => ({
    chave: i.id,
    linhas: i.estado === "pendente" ? 2 : 1,
    no: <Etiqueta item={i} proximo={i.id === proximoId} />,
  }));
  const todas = [...encontros, ...fixas];
  const cabem: { chave: string; no: ReactNode }[] = [];
  let usadas = 0;
  for (const t of todas) {
    const sobraria = todas.length - cabem.length - 1 > 0 ? 1 : 0;
    if (usadas + t.linhas + sobraria > LINHAS) break;
    cabem.push(t);
    usadas += t.linhas;
  }
  return (
    <>
      {cabem.map((t) => (
        <span key={t.chave} className="contents">
          {t.no}
        </span>
      ))}
      {todas.length > cabem.length && (
        <span className="px-1 text-[11px] leading-4 text-muted-foreground">+{todas.length - cabem.length}</span>
      )}
    </>
  );
}

function Etiqueta({ item, proximo }: { item: ItemAgenda; proximo: boolean }) {
  const feito = item.estado === "registrado" || item.estado === "regularizado";
  return (
    <span
      data-estado={item.estado}
      className={cn(
        "block rounded px-1 text-xs leading-4",
        proximo
          ? "bg-foreground font-semibold text-background"
          : item.estado === "pendente"
            ? "bg-[var(--warn-bg)] text-[var(--warn-text)]"
            : item.estado === "agendado"
              ? "bg-(--tecla-fundo) shadow-[var(--shadow-border)]"
              : "text-muted-foreground"
      )}
    >
      <span className="flex min-w-0 items-center gap-1">
        {feito && <Check size={11} weight="bold" className="shrink-0 text-[var(--ok-text)]" />}
        <span className="truncate">
          {horaCurta(item.instante)} {comQuem(item.dupla, true)}
        </span>
      </span>
      {item.estado === "pendente" && <span className="block truncate text-[11px]">falta registrar</span>}
    </span>
  );
}
