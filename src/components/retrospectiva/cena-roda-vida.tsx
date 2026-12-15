"use client";

import { Button } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { AreaRodaStory, DadosStories } from "@/lib/retrospectiva-stories";
import { cn } from "@/lib/utils";
import { INTERVALO_AREA_RODA } from "./relogio-da-edicao";
import { useBatida } from "./use-batida";

interface CenaRodaVidaProps {
  dados?: DadosStories;
  roda?: DadosStories["roda"];
  parado: boolean;
}

const CX = 150;
const CY = 150;
const RAIO_MAX = 104;

function pontoPolar(indice: number, total: number, nota: number) {
  const ang = -Math.PI / 2 + (indice / total) * Math.PI * 2;
  const r = (nota / 10) * RAIO_MAX;
  return {
    x: CX + Math.cos(ang) * r,
    y: CY + Math.sin(ang) * r,
  };
}

function pathPoligono(
  areas: AreaRodaStory[],
  campo: "inicial" | "formal",
): string {
  return (
    areas
      .map((a, i) => {
        const pt = pontoPolar(i, areas.length, a[campo]);
        return `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      })
      .join(" ") + " Z"
  );
}

/**
 * Cena 5 — "Segurar para voltar à Roda inicial":
 * Os eixos permanecem parados enquanto o contorno volta suavemente para a entrega inicial.
 * Suporta segurar no desenho (press & hold) ou clicar diretamente nas datas para acessibilidade.
 */
export function CenaRodaVida({ dados, roda: rodaProp, parado }: CenaRodaVidaProps) {
  const roda = rodaProp !== undefined ? rodaProp : dados?.roda;
  const ponteiro = useRef<number | null>(null);
  const [segurandoInicial, setSegurandoInicial] = useState(false);
  const [fixadoInicial, setFixadoInicial] = useState(false);
  const [escolha, escolher] = useState<string | null>(null);
  const quantidade = roda?.areas.length ?? 0;
  const pausas = useMemo(() => Array<number>(quantidade > 1 ? quantidade : 0).fill(INTERVALO_AREA_RODA), [quantidade]);
  const passo = useBatida(pausas, parado || escolha !== null);

  const exibindoInicial = segurandoInicial || fixadoInicial;

  const { dInicial, dFormal } = useMemo(() => {
    if (!roda) return { dInicial: "", dFormal: "" };
    return {
      dInicial: pathPoligono(roda.areas, "inicial"),
      dFormal: pathPoligono(roda.areas, "formal"),
    };
  }, [roda]);

  if (!roda?.areas.length) return null;

  const indice = escolha ? Math.max(0, roda.areas.findIndex(a => a.id === escolha)) : passo % quantidade;
  const areaAtiva = roda.areas[indice];
  const destaque = pontoPolar(indice, quantidade, exibindoInicial ? areaAtiva.inicial : areaAtiva.formal);

  return (
    <section
      aria-label="Roda da Vida: antes e depois"
      onFocusCapture={() => escolher(antes => antes ?? areaAtiva.id)}
      className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
    >
      <h2 className="max-w-[20rem] text-[clamp(1.4rem,5vw,2.35rem)] leading-[1.08] tracking-[-.035em] text-balance">
        O que mudou{" "}
        <em className="not-italic font-medium">de lá pra cá?</em>
      </h2>
      <div
        data-no-story-tap="true"
        aria-label="Avaliação exibida"
        role="group"
        className="mt-2 flex items-center gap-4 font-mono text-xs"
      >
        {[roda.dataInicial, roda.dataFormal].map((data, i) => {
          const ativa = exibindoInicial === (i === 0);
          return (
            <Button
              variant={null}
              size={null}
              type="button"
              key={i}
              aria-pressed={ativa}
              onClick={() => {
                escolher(areaAtiva.id);
                setFixadoInicial(i === 0);
              }}
              className={cn(
                "relative min-h-11 px-1 transition-opacity",
                ativa ? "opacity-100" : "opacity-70",
              )}
            >
              {data}
              {ativa && (
                <motion.span
                  layoutId="data-da-roda"
                  className="absolute inset-x-1 bottom-2 h-[2px] bg-[#c6efa4]"
                />
              )}
            </Button>
          );
        })}
      </div>
      <div
        data-no-story-tap="true"
        data-rebobinando={segurandoInicial}
        onPointerDown={(e) => {
          if (
            !e.isPrimary ||
            e.button !== 0 ||
            (e.target instanceof Element && e.target.closest("button"))
          )
            return;
          ponteiro.current = e.pointerId;
          escolher(areaAtiva.id);
          e.currentTarget.setPointerCapture(e.pointerId);
          setSegurandoInicial(true);
        }}
        onLostPointerCapture={(e) => {
          if (ponteiro.current === e.pointerId) {
            ponteiro.current = null;
            setSegurandoInicial(false);
          }
        }}
        onPointerUp={(e) => {
          if (ponteiro.current === e.pointerId) {
            ponteiro.current = null;
            setSegurandoInicial(false);
          }
        }}
        onPointerCancel={() => {
          ponteiro.current = null;
          setSegurandoInicial(false);
        }}
        className="relative flex aspect-square w-[min(79vw,42dvh,23rem)] cursor-pointer touch-none items-center justify-center"
      >
        <svg
          viewBox="0 0 300 300"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={`Roda da Vida exibindo ${
            exibindoInicial ? roda.dataInicial : roda.dataFormal
          }`}
        >
          {/* Anéis guia fixos (2, 5, 8, 10) */}
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <circle
              key={f}
              cx={CX}
              cy={CY}
              r={RAIO_MAX * f}
              fill="none"
              stroke="rgba(250, 248, 240, 0.14)"
              strokeWidth={f === 1 ? 1.1 : 0.8}
              strokeDasharray={f === 0.5 ? "3 4" : undefined}
            />
          ))}

          {/* Eixos fixos (nunca mudam de lugar ao segurar) */}
          {roda.areas.map((a, i) => {
            const fim = pontoPolar(i, roda.areas.length, 10);
            const ativa = a.id === areaAtiva.id;
            return (
              <line
                key={a.id}
                x1={CX}
                y1={CY}
                x2={fim.x}
                y2={fim.y}
                stroke={
                  ativa ? "rgba(198,239,164,.72)" : "rgba(250, 248, 240, 0.16)"
                }
                strokeWidth={ativa ? 1.4 : 0.9}
              />
            );
          })}

          {/* Contorno fantasma discreto da outra entrega para referência visual */}
          <path
            d={exibindoInicial ? dFormal : dInicial}
            fill="none"
            stroke="rgba(250, 248, 240, 0.24)"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />

          {/* Polígono vivo morfa suavemente entre formal e inicial */}
          <motion.path
            initial={false}
            d={exibindoInicial ? dInicial : dFormal}
            animate={{
              d: exibindoInicial ? dInicial : dFormal,
              fill: exibindoInicial
                ? "rgba(250, 248, 240, 0.16)"
                : "rgba(172,226,173,.27)",
              stroke: exibindoInicial ? "#FAF8F0" : "#ace2ad",
            }}
            transition={{
              duration: parado ? 0 : 0.36,
              ease: [0.22, 0.8, 0.2, 1],
            }}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />

          {/* Vértices clicáveis de cada área */}
          {roda.areas.map((a, i) => {
            const pt = pontoPolar(
              i,
              roda.areas.length,
              exibindoInicial ? a.inicial : a.formal,
            );
            const ativa = a.id === areaAtiva.id;
            return (
              <motion.circle
                key={a.id}
                initial={false}
                cx={pt.x}
                cy={pt.y}
                animate={{ cx: pt.x, cy: pt.y }}
                transition={{
                  duration: parado ? 0 : 0.36,
                  ease: [0.22, 0.8, 0.2, 1],
                }}
                r={ativa ? 5.2 : 3.4}
                fill={
                  ativa ? "#d6f49e" : exibindoInicial ? "#FAF8F0" : "#ace2ad"
                }
                stroke="#0F2528"
                strokeWidth={1.6}
              />
            );
          })}
          <motion.circle aria-hidden initial={false}
            animate={{ cx: destaque.x, cy: destaque.y }}
            transition={{ duration: parado ? 0 : .38, ease: [.22,.82,.22,1] }}
            r="9" fill="none" stroke="#e5f4b4" strokeOpacity=".78" strokeWidth="1.2" />
        </svg>

        {/* Rótulos tocáveis ao redor do círculo (respeita áreas iguais ou que oscilaram) */}
        {roda.areas.map((a, i) => {
          const ang = -Math.PI / 2 + (i / roda.areas.length) * Math.PI * 2;
          const rLabel = 128;
          const leftPct = ((CX + Math.cos(ang) * rLabel) / 300) * 100;
          const topPct = ((CY + Math.sin(ang) * rLabel) / 300) * 100;
          const ativa = a.id === areaAtiva.id;
          return (
            <motion.button
              key={a.id}
              type="button"
              aria-pressed={ativa}
              data-no-story-tap="true"
              onClick={(e) => {
                e.stopPropagation();
                escolher(a.id);
              }}
              whileTap={parado ? undefined : { scale: 0.96 }}
              style={{
                left: `${leftPct.toFixed(1)}%`,
                top: `${topPct.toFixed(1)}%`,
              }}
              className={cn(
                "absolute -translate-x-1/2 -translate-y-1/2 min-h-11 min-w-11 whitespace-nowrap px-1 font-sans text-[clamp(.71rem,3vw,.84rem)] transition-colors",
                ativa
                  ? "font-semibold text-[#d6f49e] underline underline-offset-4"
                  : "text-[#FAF8F0]/80 hover:text-[#FAF8F0]",
              )}
            >
              {a.rotulo}
            </motion.button>
          );
        })}
      </div>

      {/* Leitura enxuta da área tocada com os dois valores registrados */}
      <div className="mt-2 grid justify-items-center gap-2">
        <p className="sr-only" aria-live={escolha ? "polite" : "off"} aria-atomic="true">
          {areaAtiva.rotulo}. De {areaAtiva.inicial} para {areaAtiva.formal}.
        </p>
        <div aria-hidden className="grid place-items-center text-[clamp(1.05rem,3.8vw,1.45rem)]">
          <AnimatePresence initial={false}>
            <motion.p key={areaAtiva.id} className="col-start-1 row-start-1 flex items-baseline gap-3"
              initial={parado ? false : { opacity: 0, y: 4, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: parado ? 0 : -3, filter: parado ? "blur(0px)" : "blur(2px)", transition: { duration: parado ? 0 : .12 } }}
              transition={{ duration: parado ? 0 : .27, ease: [.22,.76,.22,1] }}>
              {areaAtiva.rotulo}
              <span className="font-mono font-medium text-[#d6f49e] tabular-nums">
                {areaAtiva.inicial} <span className="text-[.75em] opacity-75">→</span> {areaAtiva.formal}
              </span>
            </motion.p>
          </AnimatePresence>
        </div>
        <p className="max-w-[32ch] text-xs text-balance opacity-85">
          Toque numa área pra comparar as notas. Segure a roda pra voltar ao começo.
        </p>
      </div>
    </section>
  );
}
