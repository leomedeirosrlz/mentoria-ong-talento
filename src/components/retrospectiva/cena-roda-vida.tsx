"use client";

import { Button } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { AreaRodaStory, DadosStories } from "@/lib/retrospectiva-stories";
import { cn } from "@/lib/utils";
import { INTERVALO_AREA_RODA } from "./relogio-da-edicao";
import { useBatida } from "./use-batida";
import styles from "./cena-roda-vida.module.css";

interface CenaRodaVidaProps {
  dados?: DadosStories;
  roda?: DadosStories["roda"];
  parado: boolean;
}

export interface MancheteRoda {
  area: AreaRodaStory | null;
  dobrou: boolean;
  texto: string;
}

export function mancheteDaRoda(areas: readonly AreaRodaStory[]): MancheteRoda {
  let melhor: AreaRodaStory | null = null;
  let maiorDelta = 0;

  for (const area of areas) {
    const delta = area.formal - area.inicial;
    // Comparação estrita garante que empate fique com a primeira área na ordem.
    if (delta > maiorDelta) {
      maiorDelta = delta;
      melhor = area;
    }
  }

  if (!melhor) {
    return {
      area: null,
      dobrou: false,
      texto: "Sua roda, do início até agora",
    };
  }

  const dobrou = melhor.inicial > 0 && melhor.formal >= 2 * melhor.inicial;
  const texto = dobrou
    ? `${melhor.rotulo} dobrou: ${melhor.inicial} → ${melhor.formal}`
    : `${melhor.rotulo} subiu de ${melhor.inicial} para ${melhor.formal}`;

  return { area: melhor, dobrou, texto };
}

const VB_W = 376;
const VB_H = 312;
const CX = 188;
const CY = 156;
const RAIO_MAX = 84;
// Acima disso os rótulos em volta do círculo se sobrepõem num celular, então a
// fatia inteira vira o alvo do toque e o nome aparece só no cartão de leitura.
export const MAX_ROTULOS_EM_VOLTA = 8;
const RAIO_TOQUE = RAIO_MAX + 28;

function fatiaDeToque(indice: number, total: number): string {
  const passo = (Math.PI * 2) / total;
  const a0 = -Math.PI / 2 + (indice - 0.5) * passo;
  const a1 = a0 + passo;
  const f = (n: number) => n.toFixed(2);
  const x0 = CX + Math.cos(a0) * RAIO_TOQUE;
  const y0 = CY + Math.sin(a0) * RAIO_TOQUE;
  const x1 = CX + Math.cos(a1) * RAIO_TOQUE;
  const y1 = CY + Math.sin(a1) * RAIO_TOQUE;
  const grande = passo > Math.PI ? 1 : 0;
  return `M ${CX} ${CY} L ${f(x0)} ${f(y0)} A ${RAIO_TOQUE} ${RAIO_TOQUE} 0 ${grande} 1 ${f(x1)} ${f(y1)} Z`;
}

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
 * Compara início e entrega formal da Roda da Vida na mesma tela:
 * os dois polígonos ficam visíveis o tempo todo, e segurar a roda ou alternar
 * no seletor destaca a leitura inicial.
 */
export function CenaRodaVida({ dados, roda: rodaProp, parado }: CenaRodaVidaProps) {
  const roda = rodaProp !== undefined ? rodaProp : dados?.roda;
  const ponteiro = useRef<number | null>(null);
  const [segurandoInicial, setSegurandoInicial] = useState(false);
  const [fixadoInicial, setFixadoInicial] = useState(false);
  const [escolha, escolher] = useState<string | null>(null);
  const quantidade = roda?.areas.length ?? 0;
  const densa = quantidade > MAX_ROTULOS_EM_VOLTA;
  const pausas = useMemo(
    () => Array<number>(quantidade > 1 ? quantidade : 0).fill(INTERVALO_AREA_RODA),
    [quantidade],
  );
  const passo = useBatida(pausas, parado || escolha !== null);

  const exibindoInicial = segurandoInicial || fixadoInicial;

  const { dInicial, dFormal } = useMemo(() => {
    if (!roda) return { dInicial: "", dFormal: "" };
    return {
      dInicial: pathPoligono(roda.areas, "inicial"),
      dFormal: pathPoligono(roda.areas, "formal"),
    };
  }, [roda]);

  const manchete = useMemo(() => mancheteDaRoda(roda?.areas ?? []), [roda]);

  if (!roda?.areas.length) return null;

  // O passeio automático começa pela área da manchete, para o destaque e o
  // título falarem da mesma coisa na primeira leitura.
  const inicioPasseio = manchete.area
    ? Math.max(0, roda.areas.indexOf(manchete.area))
    : 0;
  const indice = escolha
    ? Math.max(
        0,
        roda.areas.findIndex((a) => a.id === escolha),
      )
    : (inicioPasseio + passo) % quantidade;
  const areaAtiva = roda.areas[indice];
  const destaque = pontoPolar(
    indice,
    quantidade,
    exibindoInicial ? areaAtiva.inicial : areaAtiva.formal,
  );
  const ptInicialAtiva = pontoPolar(indice, quantidade, areaAtiva.inicial);
  const ptFormalAtiva = pontoPolar(indice, quantidade, areaAtiva.formal);

  return (
    <section
      aria-label="Roda da Vida: antes e depois"
      data-parado={parado ? "true" : undefined}
      onFocusCapture={() => escolher((antes) => antes ?? areaAtiva.id)}
      className={styles.cena}
    >
      <h2 className="max-w-[20ch] text-[clamp(1.45rem,5.8vw,2.25rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-balance">
        {manchete.area ? (
          manchete.dobrou ? (
            <>
              {manchete.area.rotulo} dobrou:{" "}
              <span className="whitespace-nowrap text-[#FFD531] tabular-nums">
                {manchete.area.inicial} → {manchete.area.formal}
              </span>
            </>
          ) : (
            <>
              {manchete.area.rotulo}{" "}
              <span className="font-normal text-[#c5df8d]">
                subiu de {manchete.area.inicial} para {manchete.area.formal}
              </span>
            </>
          )
        ) : (
          manchete.texto
        )}
      </h2>

      <div
        data-no-story-tap="true"
        aria-label="Avaliação exibida"
        role="group"
        className="flex flex-wrap items-center justify-center gap-3 text-[clamp(0.875rem,3.6vw,1rem)]"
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
                "min-h-11 min-w-11 px-3 rounded-full inline-flex items-center gap-2 text-[clamp(0.875rem,3.6vw,1rem)] transition-colors focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD531]",
                ativa
                  ? i === 0
                    ? "border border-[#FAF8F0]/55 bg-[#FAF8F0]/14 text-[#FAF8F0] font-medium opacity-100"
                    : "border border-[#c5df8d]/60 bg-[#FAF8F0]/14 text-[#FAF8F0] font-medium opacity-100"
                  : "border border-[#FAF8F0]/20 bg-transparent font-normal text-[#FAF8F0]/80 hover:text-[#FAF8F0]",
              )}
            >
              {i === 0 ? (
                <svg
                  aria-hidden
                  width="18"
                  height="6"
                  viewBox="0 0 18 6"
                  className="shrink-0"
                  style={{ width: 18, height: 6 }}
                >
                  <line
                    x1="1"
                    y1="3"
                    x2="17"
                    y2="3"
                    stroke="#FAF8F0"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg
                  aria-hidden
                  width="18"
                  height="6"
                  viewBox="0 0 18 6"
                  className="shrink-0"
                  style={{ width: 18, height: 6 }}
                >
                  <line
                    x1="1"
                    y1="3"
                    x2="17"
                    y2="3"
                    stroke="#c5df8d"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {data}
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
            (e.target instanceof Element &&
              e.target.closest('button, [role="button"]'))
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
        className={styles.palcoRoda}
      >
        <svg
          viewBox="0 0 376 312"
          className="block h-full w-full overflow-visible"
          role={densa ? "group" : "img"}
          aria-label={`Roda da Vida comparando ${roda.dataInicial} e ${roda.dataFormal}, com destaque em ${exibindoInicial ? roda.dataInicial : roda.dataFormal}`}
        >
          {/* Anéis guia sólidos para não competir com o contorno tracejado */}
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <circle
              key={f}
              cx={CX}
              cy={CY}
              r={RAIO_MAX * f}
              fill="none"
              stroke="rgba(250, 248, 240, 0.13)"
              strokeWidth={f === 1 ? 1.1 : 0.75}
            />
          ))}

          {/* Eixos fixos */}
          {roda.areas.map((a, i) => {
            const fim = pontoPolar(i, quantidade, 10);
            const ativa = a.id === areaAtiva.id;
            return (
              <line
                key={a.id}
                x1={CX}
                y1={CY}
                x2={fim.x}
                y2={fim.y}
                stroke={
                  ativa
                    ? "rgba(214, 244, 158, 0.78)"
                    : "rgba(250, 248, 240, 0.16)"
                }
                strokeWidth={ativa ? 1.6 : 0.9}
              />
            );
          })}

          {/* Polígonos simultâneos alternando apenas destaque entre início e atual */}
          <motion.path
            data-poligono="inicial"
            initial={false}
            d={dInicial}
            strokeDasharray={exibindoInicial ? undefined : "5 4"}
            strokeLinejoin="round"
            animate={{
              fill: exibindoInicial
                ? "rgba(250, 248, 240, 0.22)"
                : "rgba(250, 248, 240, 0.08)",
              stroke: exibindoInicial ? "#FAF8F0" : "rgba(250, 248, 240, 0.68)",
              strokeWidth: exibindoInicial ? 2.6 : 1.8,
            }}
            transition={{
              duration: parado ? 0 : 0.28,
              ease: [0.22, 0.8, 0.2, 1],
            }}
          />
          <motion.path
            data-poligono="formal"
            initial={false}
            d={dFormal}
            strokeDasharray={exibindoInicial ? "5 4" : undefined}
            strokeLinejoin="round"
            animate={{
              fill: exibindoInicial
                ? "rgba(160, 198, 68, 0.07)"
                : "rgba(160, 198, 68, 0.30)",
              stroke: exibindoInicial
                ? "rgba(197, 223, 141, 0.50)"
                : "#c5df8d",
              strokeWidth: exibindoInicial ? 1.6 : 2.6,
            }}
            transition={{
              duration: parado ? 0 : 0.28,
              ease: [0.22, 0.8, 0.2, 1],
            }}
          />

          {/* Segmento de salto no eixo ativo */}
          <line
            x1={ptInicialAtiva.x}
            y1={ptInicialAtiva.y}
            x2={ptFormalAtiva.x}
            y2={ptFormalAtiva.y}
            stroke={
              areaAtiva.formal > areaAtiva.inicial
                ? "#FFD531"
                : "rgba(250, 248, 240, 0.72)"
            }
            strokeWidth={2.6}
            strokeLinecap="round"
          />

          {/* Vértices da forma inicial */}
          {roda.areas.map((a, i) => {
            const pt = pontoPolar(i, quantidade, a.inicial);
            const ativa = a.id === areaAtiva.id;
            return (
              <circle
                key={`inicial-${a.id}`}
                cx={pt.x}
                cy={pt.y}
                r={ativa ? 3.8 : 2.3}
                fill="#173236"
                stroke="#FAF8F0"
                strokeOpacity={exibindoInicial || ativa ? 0.95 : 0.62}
                strokeWidth={1.5}
              />
            );
          })}

          {/* Vértices da forma atual */}
          {roda.areas.map((a, i) => {
            const pt = pontoPolar(i, quantidade, a.formal);
            const ativa = a.id === areaAtiva.id;
            return (
              <circle
                key={`formal-${a.id}`}
                cx={pt.x}
                cy={pt.y}
                r={ativa ? 5.6 : 3.6}
                fill={
                  ativa
                    ? a.formal > a.inicial
                      ? "#FFD531"
                      : "#d6f49e"
                    : "#c5df8d"
                }
                fillOpacity={exibindoInicial && !ativa ? 0.45 : 1}
                stroke="#0F2528"
                strokeWidth={1.6}
              />
            );
          })}

          <motion.circle
            aria-hidden
            initial={false}
            animate={{ cx: destaque.x, cy: destaque.y }}
            transition={{
              duration: parado ? 0 : 0.28,
              ease: [0.22, 0.82, 0.22, 1],
            }}
            r={9.5}
            fill="none"
            stroke={exibindoInicial ? "#FAF8F0" : "#FFD531"}
            strokeOpacity={0.85}
            strokeWidth={1.4}
          />

          {densa &&
            roda.areas.map((a, i) => (
              <path
                key={`toque-${a.id}`}
                d={fatiaDeToque(i, quantidade)}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-pressed={a.id === areaAtiva.id}
                aria-label={`${a.rotulo}. De ${a.inicial} para ${a.formal}.`}
                data-no-story-tap="true"
                className={styles.alvo}
                onClick={(e) => {
                  e.stopPropagation();
                  escolher(a.id);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  escolher(a.id);
                }}
              />
            ))}
        </svg>

        {/* Rótulos tocáveis ao redor do círculo, ancorados fora da linha externa */}
        {!densa && roda.areas.map((a, i) => {
          const ang = -Math.PI / 2 + (i / quantidade) * Math.PI * 2;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);

          let x: number;
          let y: number;
          let ancoragem: string;
          let maxWidthPct: string;

          if (Math.abs(cos) < 0.25) {
            const rLabel = RAIO_MAX + 8;
            x = CX + cos * rLabel;
            y = CY + sin * rLabel;
            ancoragem =
              sin < 0
                ? "-translate-x-1/2 -translate-y-full items-end justify-center pb-1 text-center"
                : "-translate-x-1/2 translate-y-0 items-start justify-center pt-1 text-center";
            maxWidthPct = "46%";
          } else if (cos >= 0.25) {
            const rLabel = RAIO_MAX + (Math.abs(sin) < 0.3 ? 10 : 12);
            x = CX + cos * rLabel;
            y = CY + sin * rLabel;
            ancoragem =
              "translate-x-0 -translate-y-1/2 items-center justify-start text-left";
            maxWidthPct = `${(((VB_W - x) / VB_W) * 100).toFixed(1)}%`;
          } else {
            const rLabel = RAIO_MAX + (Math.abs(sin) < 0.3 ? 10 : 12);
            x = CX + cos * rLabel;
            y = CY + sin * rLabel;
            ancoragem =
              "-translate-x-full -translate-y-1/2 items-center justify-end text-right";
            maxWidthPct = `${((x / VB_W) * 100).toFixed(1)}%`;
          }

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
                left: `${((x / VB_W) * 100).toFixed(1)}%`,
                top: `${((y / VB_H) * 100).toFixed(1)}%`,
                maxWidth: maxWidthPct,
              }}
              className={cn(
                "absolute min-h-11 min-w-11 px-1 inline-flex rounded-md break-words hyphens-auto font-sans text-[clamp(0.8125rem,3.4vw,0.9375rem)] leading-[1.15] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD531]",
                ancoragem,
                ativa
                  ? cn(
                      "z-10 font-semibold underline decoration-2 underline-offset-4",
                      a.formal > a.inicial
                        ? "text-[#FFD531]"
                        : "text-[#d6f49e]",
                    )
                  : "text-[#FAF8F0]/90 hover:text-[#FAF8F0]",
              )}
            >
              {a.rotulo}
            </motion.button>
          );
        })}
      </div>

      {/* Leitura enxuta da área tocada com os dois valores registrados */}
      <div className="grid justify-items-center gap-2">
        <p
          className="sr-only"
          aria-live={escolha ? "polite" : "off"}
          aria-atomic="true"
        >
          {areaAtiva.rotulo}. De {areaAtiva.inicial} para {areaAtiva.formal}.
        </p>
        <div
          aria-hidden
          className="grid place-items-center rounded-2xl border border-[#FAF8F0]/18 bg-[#0d2125]/70 px-5 py-2.5 text-[clamp(1.125rem,4.8vw,1.45rem)]"
        >
          <AnimatePresence initial={false}>
            <motion.p
              key={areaAtiva.id}
              className="col-start-1 row-start-1 flex flex-wrap items-baseline justify-center gap-3"
              initial={
                parado ? false : { opacity: 0, y: 4, filter: "blur(3px)" }
              }
              animate={
                parado
                  ? { opacity: 1, y: 0 }
                  : { opacity: 1, y: 0, filter: "blur(0px)" }
              }
              exit={
                parado
                  ? { opacity: 0, y: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      y: -3,
                      filter: "blur(2px)",
                      transition: { duration: 0.12 },
                    }
              }
              transition={{
                duration: parado ? 0 : 0.27,
                ease: [0.22, 0.76, 0.22, 1],
              }}
            >
              <span>{areaAtiva.rotulo}</span>
              <span className="font-mono font-semibold whitespace-nowrap tabular-nums">
                <span className="text-[#FAF8F0]/80">{areaAtiva.inicial}</span>{" "}
                <span className="text-[0.8em] text-[#FAF8F0]/70">→</span>{" "}
                <span
                  className={
                    areaAtiva.formal > areaAtiva.inicial
                      ? "text-[#d6f49e]"
                      : "text-[#FAF8F0]"
                  }
                >
                  {areaAtiva.formal}
                </span>
              </span>
            </motion.p>
          </AnimatePresence>
        </div>
        <p className="max-w-[34ch] text-[clamp(0.8125rem,3.4vw,0.9375rem)] leading-snug text-[#FAF8F0]/88 text-balance">
          {densa
            ? "Toque numa fatia da roda pra comparar as notas."
            : "Toque numa área pra comparar as notas."}{" "}
          Segure a roda pra ver a primeira avaliação.
        </p>
      </div>
    </section>
  );
}
