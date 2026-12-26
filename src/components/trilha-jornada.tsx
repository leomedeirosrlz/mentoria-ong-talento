"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Flag, FlagCheckered, Medal, Trophy } from "@phosphor-icons/react";
import {
  formatDate,
  formatDateTime,
  progressoTrilha,
  rotuloPasso,
  type EstadoNoJornada,
  type JornadaDupla,
  type MarcoJornada,
  type NoJornada,
} from "@/lib/ciclo";
import type { DuplaStatus } from "@/lib/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFadeX } from "@/lib/use-fade-x";
import { cn } from "@/lib/utils";

const ICONE_MARCO: Record<MarcoJornada, typeof Flag> = {
  primeiro: Flag,
  metade: Medal,
  reta_final: FlagCheckered,
  completo: Trophy,
};

const MARCO_SR: Record<MarcoJornada, string> = {
  primeiro: "primeiro encontro",
  metade: "metade do caminho",
  reta_final: "reta final",
  completo: "último encontro",
};

const MARCO_SR_SESSAO: Record<MarcoJornada, string> = {
  primeiro: "primeira sessão",
  metade: "metade do caminho",
  reta_final: "reta final",
  completo: "última sessão",
};

/** Disco do passo — mesma gramática dos dots da agenda: fill = aconteceu,
 *  lime de contorno = compromisso firmado (agendado/remarcado), anel warn =
 *  incerteza, apagado = não rolou ou passo do guia sem data. O "passo atual"
 *  não muda a cor do disco: ganha um anel lime por fora (posição ≠ situação). */
const DISCO: Record<EstadoNoJornada, string> = {
  realizado_completo: "bg-[var(--brand-lime)] text-[var(--brand-ink)]",
  pendente_registro: "bg-[var(--warn)] text-[var(--brand-ink)]",
  regularizado_anistia: "bg-muted text-muted-foreground ring-1 ring-inset ring-border",
  limbo: "ring-2 ring-inset ring-[var(--warn)]/70 text-[var(--warn-text)]",
  agendado:
    "bg-[var(--brand-lime)]/20 text-foreground ring-1 ring-inset ring-[var(--brand-lime)]/60",
  nao_aconteceu: "bg-muted text-muted-foreground line-through",
  futuro: "bg-muted text-muted-foreground",
};

/** Legenda visível só com o que o mentor precisa ler: feito, pendente e o
 *  próximo passo. Os demais estados (agendado, a confirmar, não aconteceu,
 *  a caminho) seguem no aria-label/title de cada bolinha. */
function chaveDot(estado: "realizado_completo" | "pendente_registro" | "proximo"): React.ReactNode {
  switch (estado) {
    case "realizado_completo":
      return <span aria-hidden className="size-2 rounded-full bg-[var(--brand-lime)]" />;
    case "pendente_registro":
      return <span aria-hidden className="size-2 rounded-full bg-[var(--warn)]" />;
    case "proximo":
      return <span aria-hidden className="size-2 rounded-full ring-2 ring-[var(--brand-lime)]" />;
  }
}

/** Label falado do passo — o número sozinho não carrega a situação. O
 *  substantivo segue a trilha: "3º encontro" (DPP) ou "Sessão 3" (esp). */
function rotuloNo(no: NoJornada, atual: boolean, sessao: boolean): string {
  const n = rotuloPasso({ esp: sessao, numero: no.numero });
  const oa = sessao ? "a" : "o";
  const quandoReal = no.encontro?.realizado_em ?? no.encontro?.data_hora;
  let base: string;
  switch (no.estado) {
    case "realizado_completo":
      base = `${n}, realizad${oa} em ${formatDate(quandoReal)}, registro entregue`;
      break;
    case "pendente_registro":
      base = `${n}, realizad${oa} em ${formatDate(quandoReal)}, registro pendente`;
      break;
    case "regularizado_anistia":
      base = `${n}, regularizado por resumo`;
      break;
    case "limbo":
      base = `${n}, agendad${oa} para ${formatDate(no.encontro?.data_hora)}, já passou, falta registrar`;
      break;
    case "agendado":
      base = `${n}, agendad${oa} para ${formatDate(no.encontro?.data_hora)}`;
      break;
    case "nao_aconteceu":
      base = `${n}, não aconteceu`;
      break;
    case "futuro":
      base = no.evento.data
        ? `${n}, a realizar, sugerido ${formatDate(no.evento.data)}`
        : `${n}, a realizar, data a combinar`;
      break;
  }
  if (atual && no.estado !== "limbo") base += " · próximo passo";
  if (no.marco) base += ` · marco: ${(sessao ? MARCO_SR_SESSAO : MARCO_SR)[no.marco]}`;
  return base;
}

/** O limbo começa no horário marcado; enquanto a chamada dura ainda não há
 *  o que cobrar (mesma régua da limboFechado, usada no card da home). */
function comChamadaNoAr(no: NoJornada, agoraMs: number): NoJornada {
  const e = no.encontro;
  if (no.estado !== "limbo" || !e?.data_hora) return no;
  const fim = new Date(e.data_hora).getTime() + Math.max(e.duracao_min, 0) * 60_000;
  return fim < agoraMs ? no : { ...no, estado: "agendado" };
}

/** "o 2º e o 3º encontro" / "a sessão 1" — o que já passou sem registro. */
function faltaRegistrar(nos: NoJornada[], sessao: boolean): string | null {
  const numeros = nos
    .filter((n) => n.estado === "pendente_registro" || n.estado === "limbo")
    .map((n) => n.numero);
  if (numeros.length === 0) return null;
  if (numeros.length > 3)
    return `Falta registrar ${numeros.length} ${sessao ? "sessões" : "encontros"}.`;
  const lista = new Intl.ListFormat("pt-BR").format(
    numeros.map((n) => (sessao ? String(n) : `o ${n}º`))
  );
  if (!sessao) return `Falta registrar ${lista} encontro.`;
  return `Falta registrar ${numeros.length > 1 ? "as sessões" : "a sessão"} ${lista}.`;
}

/** Caption do passo atual: o que falta fazer, em texto — cor nunca é o único
 *  canal, e a legenda pequena não carrega ação. */
function textoProximo(no: NoJornada | undefined, sessao: boolean): string | null {
  if (!no) return null;
  const proxim = sessao ? "Próxima" : "Próximo";
  const passo = sessao ? `sessão ${no.numero}` : `${no.numero}º encontro`;
  const oa = sessao ? "a" : "o";
  if (no.estado === "agendado")
    return `${proxim}: ${passo}, ${formatDateTime(no.encontro?.data_hora)}.`;
  if (no.estado === "nao_aconteceu")
    // o "não aconteceu" é sempre marcação de alguém (mentor, jovem ou
    // coord) — se foi engano, o caminho de volta é o Desfazer na linha
    return `${sessao ? "A" : "O"} ${passo} não aconteceu. Dá para remarcar ou desfazer.`;
  return no.evento.data
    ? `${proxim}: ${passo}, sugerid${oa} ${formatDate(no.evento.data)}.`
    : `${proxim}: ${passo}, data a combinar.`;
}

/** Mapa do ciclo da dupla: os encontros oficiais da janela como trilha de
 *  passos. Cada nó linka pro card do encontro na ficha — lá o mentor edita o
 *  registro ou completa o que falta; nó sem encontro (futuro) cai na ficha.
 *  O anel marca "você está aqui"; a cor de cada disco diz o que falta. */
export function TrilhaJornada({
  jornada,
  statusDupla,
  duplaId,
  sessao = false,
  quieta = false,
}: {
  jornada: JornadaDupla;
  statusDupla: DuplaStatus;
  duplaId: string;
  /** Trilha de especialista: os nós são sessões ("Sessão 3"), não encontros. */
  sessao?: boolean;
  /** dentro de um cartão que já tem o seu título: "Jornada" vira rótulo */
  quieta?: boolean;
}) {
  const refAtual = useRef<HTMLLIElement | null>(null);
  const [agoraMs] = useState(() => Date.now());
  const { ref: refStrip, maskStyle } = useFadeX<HTMLOListElement>();

  // strip rola horizontal só no mobile (16 alvos de 44px ≈ 800px > 375px) —
  // sem o scroll o passo atual sairia da tela; mesmo padrão do rail da
  // agenda. Rola o ol direto (nunca o documento): scrollIntoView agiria no
  // scrollport mais próximo, que é a página inteira — ela descia até o nó
  // ao carregar
  useEffect(() => {
    const el = refAtual.current;
    const strip = el?.closest("ol");
    if (!el || !strip) return;
    // o li inclui o conector flex-1 — centraliza no disco (o link), não na linha
    const disco = el.querySelector<HTMLElement>("a") ?? el;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alvo =
      strip.scrollLeft +
      disco.getBoundingClientRect().left -
      strip.getBoundingClientRect().left -
      (strip.clientWidth - disco.clientWidth) / 2;
    strip.scrollTo({ left: alvo, behavior: reduz ? "auto" : "smooth" });
  }, []);

  if (jornada.nos.length < 2) return null;

  const nos = jornada.nos.map((n) => comChamadaNoAr(n, agoraMs));

  const noAtual = nos.find((n) => n.numero === jornada.proximoNumero);
  const estadosPresentes = new Set(nos.map((n) => n.estado));
  // passo atual que já passou não é "próximo": é pendência
  const atualPassou = noAtual?.estado === "limbo";
  const legenda: { chave: "realizado_completo" | "pendente_registro" | "proximo"; texto: string }[] = [
    ...(estadosPresentes.has("realizado_completo")
      ? [{ chave: "realizado_completo" as const, texto: "feito" }]
      : []),
    ...(estadosPresentes.has("pendente_registro") || estadosPresentes.has("limbo")
      ? [{ chave: "pendente_registro" as const, texto: "falta registrar" }]
      : []),
    ...(noAtual
      ? [{ chave: "proximo" as const, texto: atualPassou ? "você está aqui" : "próximo" }]
      : []),
  ];
  const percorrido = (n: NoJornada) =>
    n.estado === "realizado_completo" ||
    n.estado === "pendente_registro" ||
    n.estado === "limbo";

  const caption =
    statusDupla === "pausada"
      ? "Jornada pausada. Ela retoma de onde a dupla parou."
      : statusDupla === "concluida"
        ? "Jornada concluída. A dupla fechou o ciclo."
        : statusDupla === "encerrada"
          ? "Dupla encerrada. A jornada guarda o que aconteceu."
          : jornada.completa
            ? `Jornada concluída: ${progressoTrilha({ esp: sessao, feitos: jornada.total, total: jornada.total })}.`
            : null;
  const pendencia = caption ? null : faltaRegistrar(nos, sessao);
  const proximo =
    caption || atualPassou || noAtual?.estado === "pendente_registro"
      ? null
      : textoProximo(noAtual, sessao);

  return (
    <section aria-label="Jornada da dupla">
      <div className="flex items-center gap-2">
        <h2 className={quieta ? "text-sm" : "text-lg font-semibold tracking-tight"}>Jornada</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {progressoTrilha({
            esp: sessao,
            feitos: jornada.feitos,
            total: jornada.total,
          })}
        </p>
        {legenda.length > 0 && (
          <Popover>
            <PopoverTrigger className="-my-2 ml-auto inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Legenda
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(18rem,calc(100vw-2rem))] space-y-2 p-4 text-sm">
              {(pendencia || proximo) && <p>{[pendencia, proximo].filter(Boolean).join(" ")}</p>}
              {jornada.faseAtual && (
                <p className="text-muted-foreground">
                  Fase {jornada.faseAtual.indice} de {jornada.faseAtual.total}: {jornada.faseAtual.nome}
                </p>
              )}
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {legenda.map((item) => (
                  <span key={item.chave} className="flex items-center gap-1.5">
                    {chaveDot(item.chave)}
                    {item.texto}
                  </span>
                ))}
              </p>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {/* pt-2.5 abre espaço pro marcador de marco que flutua acima do disco.
          Barra oculta sempre: quando rola (mobile) a máscara de fade é o
          indicador de continuação, não a barra */}
      <ol
        ref={refStrip}
        style={maskStyle}
        className="mt-1 flex items-center overflow-x-auto overscroll-x-contain scroll-px-4 px-1.5 pt-2.5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {nos.map((no, i) => {
          const atual = no.numero === jornada.proximoNumero;
          const viradaFase = i > 0 && no.evento.fase !== nos[i - 1].evento.fase;
          const rotulo = rotuloNo(no, atual, sessao);
          const IconeMarco = no.marco ? ICONE_MARCO[no.marco] : null;
          return (
            <li
              key={no.evento.id}
              ref={atual ? refAtual : undefined}
              className={cn("flex items-center", i > 0 ? "flex-1" : "shrink-0")}
            >
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "h-px flex-1",
                    // gap maior na virada de fase — os grupos ficam implícitos,
                    // o nome da fase corrente vive na caption. No sm+ o mínimo
                    // encolhe: 16 nós de 24px + mínimos precisam caber no card
                    // de ~448px (xl com 2 colunas) sem rolar
                    viradaFase ? "min-w-3 sm:min-w-2" : "min-w-1.5 sm:min-w-0.5",
                    percorrido(nos[i - 1]) && percorrido(no)
                      ? "bg-[var(--brand-lime)]"
                      : "bg-border"
                  )}
                />
              )}
                {/* size-11→sm:size-6 = hit area de 44px (mobile, por isso a
                    trilha rola) / 24px (sm+, mínimo de alvo pointer — assim os
                    16 nós cabem no card sem rolagem). Tocar o passo abre o
                    card dele na ficha */}
                <Link
                  // o nó abre a aba Encontros; com encontro, leva ao card dele
                  href={
                    no.encontro
                      ? `/duplas/${duplaId}?aba=encontros#registrar-${no.encontro.id}`
                      : `/duplas/${duplaId}?aba=encontros`
                  }
                  prefetch={false}
                  aria-label={rotulo}
                  title={rotulo}
                  aria-current={atual ? "step" : undefined}
                  className="group grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-6"
                >
                  <span className="relative">
                    {atual && (
                      <span
                        aria-hidden
                        className="absolute -inset-1 rounded-full ring-2 ring-[var(--brand-lime)]"
                      />
                    )}
                    <span
                      className={cn(
                        "relative grid size-6 place-items-center rounded-full font-mono text-[11px] font-semibold leading-none tabular-nums transition-transform group-hover:scale-110",
                        DISCO[no.estado]
                      )}
                    >
                      {no.numero}
                    </span>
                    {/* o marco só é desenhado depois de atingido — nada de
                        cadeado (framing de falta é anti-motivacional) */}
                    {IconeMarco && (
                      <IconeMarco
                        aria-hidden
                        size={13}
                        weight="fill"
                        className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[var(--warn-text)]"
                      />
                    )}
                  </span>
                </Link>
            </li>
          );
        })}
      </ol>

      {caption && <p className="mt-1 text-xs text-muted-foreground">{caption}</p>}
    </section>
  );
}
