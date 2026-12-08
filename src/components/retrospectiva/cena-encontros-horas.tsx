"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ContadorFlip } from "./contador-flip";
import type { RetroDemoDados } from "./fixtures-demo";

const CURVA = [0.22, 0.75, 0.18, 1] as const;

export function CenaEncontrosHoras({
  dados,
  onRipple,
}: {
  dados: RetroDemoDados;
  onRipple: (x: number, y: number, forca?: number) => void;
}) {
  const reduzido = useMovimentoReduzido();
  const [temTotal, setTemTotal] = useState(false);
  const [horas, setHoras] = useState(false);
  const [revisitando, setRevisitando] = useState(false);
  const [travado, setTravado] = useState(false);
  useEffect(() => {
    if (revisitando || reduzido) return;
    const somar = window.setTimeout(() => setTemTotal(true), 540);
    const virar = window.setTimeout(() => setHoras(true), 2440);
    return () => {
      window.clearTimeout(somar);
      window.clearTimeout(virar);
    };
  }, [revisitando, reduzido]);
  const mostrarHoras = horas || (reduzido && !revisitando);
  const mostrarTotal = temTotal || reduzido;
  const total = String(dados.encontrosRealizados);
  const completar = () => {
    setTemTotal(true);
    setHoras(true);
    onRipple(0.52, 0.5);
  };

  return (
    <section
      aria-label="Encontros e horas em dupla"
      className="relative grid h-full place-items-center px-7 text-center"
    >
      <AnimatePresence mode="wait" initial={false}>
        {mostrarHoras ? (
          <motion.div
            key="horas"
            className="flex flex-col items-center"
            initial={{ opacity: 0, y: reduzido ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduzido ? 0 : 0.26, ease: CURVA }}
          >
            <p className="mb-[clamp(1.4rem,5dvh,3rem)] text-[clamp(1.15rem,4vw,1.8rem)] tracking-tight">
              Sabe quanto tempo deu?
            </p>
            <ContadorFlip
              valor={dados.horasEmDupla}
              casas={Math.max(2, String(dados.horasEmDupla).length)}
              unidade="horas em dupla"
              duracaoMs={2200}
              ativo
              onConcluir={() => {
                setTravado(true);
                onRipple(0.5, 0.52);
              }}
            />
            <motion.button
              type="button"
              data-no-story-tap="true"
              aria-label="Rever o total de encontros"
              initial={false}
              animate={{ opacity: travado || reduzido ? 1 : 0 }}
              onClick={() => {
                setRevisitando(true);
                setTemTotal(true);
                setHoras(false);
              }}
              className="mt-5 min-h-11 font-mono text-xs tracking-wide"
            >
              {dados.encontrosRealizados} encontros · {dados.periodo}
            </motion.button>
          </motion.div>
        ) : (
          <motion.button
            key="encontros"
            type="button"
            aria-label="Revelar horas em dupla"
            data-no-story-tap="true"
            onClick={completar}
            exit={{ opacity: 0, y: reduzido ? 0 : -14 }}
            transition={{ duration: reduzido ? 0 : 0.2 }}
            className="flex flex-col items-center"
          >
            <span className="mb-4 text-[clamp(1.15rem,4vw,1.8rem)] tracking-tight">
              E depois daquela conversa?
            </span>
            <span className="flex items-baseline text-[clamp(6rem,min(28vw,22dvh),12rem)] font-semibold leading-none tracking-[-.085em] tabular-nums">
              <motion.span
                layoutId="numero-do-encontro"
                layout="position"
                className="inline-block"
              >
                {mostrarTotal ? total[0] : "1"}
              </motion.span>
              {mostrarTotal && total.slice(1) && (
                <motion.span
                  initial={{ clipPath: "inset(0 100% 0 0)" }}
                  animate={{ clipPath: "inset(0 0% 0 0)" }}
                  transition={{ duration: reduzido ? 0 : 0.44, ease: CURVA }}
                >
                  {total.slice(1)}
                </motion.span>
              )}
            </span>
            <span className="mt-1 text-[clamp(2rem,6vw,3.2rem)] leading-none tracking-tight italic [font-family:Georgia,serif]">
              {mostrarTotal ? "encontros" : "encontro"}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}
