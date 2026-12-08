"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { motion, useIsPresent } from "motion/react";
import { CirculoCaneta } from "./circulo-caneta";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";

interface Props {
  dados: RetroDemoDados;
  lembrancaEscolhida: EncontroRetroDemo | null;
  onEscolher: (encontro: EncontroRetroDemo) => void;
  onAvancarParaCard: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}

export function CenaEscolhaLembranca({
  dados,
  lembrancaEscolhida,
  onEscolher,
  onAvancarParaCard,
  onRipple,
}: Props) {
  const encontros = dados.encontros;
  const [indice, setIndice] = useState(() => {
    const escolhido = encontros.findIndex(
      (e) => e.numero === lembrancaEscolhida?.numero,
    );
    return escolhido >= 0 ? escolhido : Math.floor((encontros.length - 1) / 2);
  });
  const [confirmando, setConfirmando] = useState(false);
  const reduzido = useMovimentoReduzido();
  const presente = useIsPresent();
  useEffect(() => {
    if (!confirmando || !presente) return;
    const id = window.setTimeout(onAvancarParaCard, reduzido ? 0 : 520);
    return () => window.clearTimeout(id);
  }, [confirmando, presente, reduzido, onAvancarParaCard]);
  const encontro = encontros[indice];
  if (!encontro) return null;

  return (
    <section
      aria-label="Escolha o encontro que você guardaria"
      className="relative flex h-full flex-col items-center justify-center px-6"
    >
      <h2 className="mb-[clamp(1.4rem,4.5dvh,3rem)] max-w-[22rem] text-center text-[clamp(1.5rem,5.2vw,2.4rem)] leading-[1.06] tracking-[-.045em] text-balance">
        Qual encontro{" "}
        <em className="[font-family:Georgia,serif]">você guardaria?</em>
      </h2>
      <motion.div
        layoutId="moldura-lembranca"
        transition={{ duration: reduzido ? 0 : 0.5, ease: [0.32, 0, 0.15, 1] }}
        className="relative w-[min(80vw,22rem)] bg-[#f3f4e8] text-[#323232] shadow-[4px_6px_0_#a0c644]"
      >
        <Button
          variant={null}
          size={null}
          type="button"
          aria-label={`Guardar encontro ${encontro.numero}, ${encontro.tema || encontro.dataCurta}`}
          aria-pressed={
            confirmando || lembrancaEscolhida?.numero === encontro.numero
          }
          onClick={() => {
            if (!confirmando) {
              onEscolher(encontro);
              setConfirmando(true);
              onRipple(0.56, 0.49, 0.8);
            }
          }}
          className="relative flex min-h-[clamp(9.5rem,24dvh,14rem)] w-full flex-col items-start justify-between overflow-hidden rounded-none border-0 whitespace-normal px-6 py-6 text-left"
        >
          <span className="w-full border-b border-current/30 pb-2.5 font-mono text-[.66rem] tracking-[.09em] uppercase">
            Encontro {String(encontro.numero).padStart(2, "0")} ·{" "}
            {encontro.dataCurta}
          </span>
          <motion.span
            key={encontro.numero}
            initial={reduzido ? false : { x: 7, opacity: 0.5 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.16 }}
            className="relative my-3 inline-block max-w-full text-[clamp(1.6rem,6vw,2.6rem)] leading-[1.07] font-medium tracking-[-.047em] text-balance"
          >
            {encontro.tema || encontro.dataCurta}
            <CirculoCaneta
              visivel={
                confirmando || lembrancaEscolhida?.numero === encontro.numero
              }
              cor="#526c28"
              duracao={0.47}
              espessura={2.1}
              className="absolute -inset-x-[6%] -inset-y-[20%] h-[145%] w-[112%] -rotate-2"
            />
          </motion.span>
          <span className="text-xs">
            {confirmando ? "Guardado." : "Toque na lembrança para guardar."}
          </span>
        </Button>
      </motion.div>
      <div
        className="mt-[clamp(1rem,3.7dvh,2.2rem)] w-[min(79vw,22rem)]"
        data-no-story-tap="true"
        data-capture-drag="true"
      >
        <div className="relative flex h-12 items-center justify-between px-[6px]">
          {encontros.map((item, i) => (
            <span
              key={item.numero}
              aria-hidden="true"
              className="h-8 w-[3px] origin-center bg-current transition-[transform,opacity,color] duration-150"
              style={{
                transform: `scaleY(${Math.max(0.32, 1.1 - Math.abs(i - indice) * 0.22)})`,
                opacity: i === indice ? 1 : 0.55,
                color: i === indice ? "var(--retro-tinta)" : "inherit",
              }}
            />
          ))}
          <input
            type="range"
            min={1}
            max={encontros.length}
            step={1}
            value={indice + 1}
            disabled={confirmando}
            aria-label="Percorrer encontros realizados"
            aria-valuetext={`Encontro ${encontro.numero}, ${encontro.dataCurta}, ${encontro.tema}`}
            onChange={(e) => setIndice(Number(e.currentTarget.value) - 1)}
            className="absolute inset-0 h-full w-full cursor-ew-resize touch-none appearance-none bg-transparent text-transparent outline-offset-1 [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:bg-transparent"
          />
        </div>
        <div className="flex justify-between font-mono text-[.65rem] tracking-wide">
          <span>{encontros[0].mesAno}</span>
          <span>Deslize a tira</span>
          <span>{encontros[encontros.length - 1].mesAno}</span>
        </div>
      </div>
    </section>
  );
}
