"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CirculoCaneta } from "./circulo-caneta";
import type { RetroDemoDados } from "./fixtures-demo";

interface Props {
  dados: RetroDemoDados;
  onAvancar: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}

const CURVA = [0.25, 0.82, 0.22, 1] as const;

export function CenaPrimeiraConversa({ dados, onAvancar, onRipple }: Props) {
  const encontro = dados.encontros[0];
  const partes = encontro?.dataCurta.match(/^(\d{1,2}) de (.+)$/i);
  const reduzido = useMovimentoReduzido();
  const [revelado, setRevelado] = useState(false);
  const [anotado, setAnotado] = useState(false);
  const mostrarData = dados.comecando || revelado || reduzido;
  const mostrarTema = anotado || (!dados.comecando && reduzido);
  const numero = encontro?.numero ?? 1;
  const centro = dados.comecando
    ? numero
    : (partes?.[1] ?? encontro?.dataCurta ?? numero);
  const legenda = dados.comecando ? encontro?.dataCurta : partes?.[2];

  useEffect(() => {
    if (dados.comecando || reduzido) return;
    const dia = window.setTimeout(() => setRevelado(true), 440);
    const tema = window.setTimeout(() => setAnotado(true), 1350);
    return () => {
      window.clearTimeout(dia);
      window.clearTimeout(tema);
    };
  }, [dados.comecando, reduzido]);

  const marcar = () => {
    if (mostrarTema) {
      onAvancar();
      return;
    }
    setRevelado(true);
    setAnotado(true);
    onRipple(0.48, 0.5);
  };

  return (
    <section
      aria-label={
        dados.comecando
          ? "Meu primeiro encontro no Realiza"
          : "A primeira conversa"
      }
      className="relative flex h-full w-full flex-col items-center justify-center px-7 text-center"
    >
      <p className="mb-[clamp(1rem,4dvh,2.7rem)] text-[clamp(1.08rem,3.4vw,1.7rem)] font-medium tracking-tight">
        {dados.comecando
          ? "Meu primeiro encontro no Realiza"
          : "Lembra do primeiro encontro?"}
      </p>
      <Button
        variant={null}
        size={null}
        type="button"
        onClick={marcar}
        data-no-story-tap="true"
        aria-keyshortcuts="ArrowLeft ArrowRight"
        aria-label={
          mostrarTema
            ? "Continuar a retrospectiva"
            : dados.comecando
              ? "Circular meu primeiro encontro"
              : "Revelar a primeira conversa"
        }
        className="relative flex min-w-40 flex-col items-center whitespace-normal rounded-sm border-0 text-current"
      >
        <motion.span
          initial={false}
          animate={{
            opacity: mostrarData ? 1 : 0,
            y: mostrarData || reduzido ? 0 : 10,
          }}
          transition={{ duration: reduzido ? 0 : 0.48, ease: CURVA }}
          className="relative inline-block px-5 font-sans text-[clamp(4.9rem,min(26vw,18dvh),10rem)] font-semibold leading-[.97] tracking-[-.075em] tabular-nums"
        >
          {centro}
          <CirculoCaneta
            visivel={Boolean(dados.comecando ? mostrarTema : mostrarData)}
            cor="var(--retro-tinta)"
            espessura={2.6}
            duracao={0.8}
            className="absolute -inset-x-[15%] -inset-y-[12%] h-[126%] w-[130%] -rotate-6"
          />
        </motion.span>
        {legenda && (!dados.comecando || mostrarTema) && (
          <motion.span
            layoutId={dados.comecando ? undefined : "mes-da-lembranca"}
            transition={{ duration: reduzido ? 0 : 0.5, ease: CURVA }}
            className="relative mt-4 text-[clamp(2.1rem,7vw,4rem)] leading-none tracking-[-.05em] italic [font-family:Georgia,serif]"
          >
            {legenda}
          </motion.span>
        )}
      </Button>
      <div className="relative mt-[clamp(1.4rem,5dvh,3.3rem)] min-h-[4.5rem] max-w-[21rem]">
        {dados.comecando && !mostrarTema ? (
          <p className="text-sm">Toque no {numero} para circular.</p>
        ) : (
          <motion.div
            initial={false}
            animate={{
              opacity: mostrarTema ? 1 : 0,
              y: mostrarTema || reduzido ? 0 : 9,
            }}
            transition={{ duration: reduzido ? 0 : 0.4, ease: CURVA }}
          >
            {!dados.comecando && (
              <p className="font-mono text-[.66rem] font-medium tracking-[.13em] uppercase">
                Encontro{" "}
                <motion.span
                  layoutId="numero-do-encontro"
                  className="inline-block"
                >
                  {numero}
                </motion.span>
              </p>
            )}
            {encontro?.tema && (
              <h2 className="mt-2 text-[clamp(1.05rem,3.7vw,1.6rem)] leading-tight font-medium text-balance">
                {encontro.tema}
              </h2>
            )}
          </motion.div>
        )}
        <motion.p
          aria-hidden="true"
          initial={false}
          animate={{ opacity: mostrarTema ? 0.8 : 0 }}
          transition={{ duration: reduzido ? 0 : 0.3, delay: reduzido ? 0 : 0.16 }}
          className="pointer-events-none absolute top-full left-1/2 mt-2 flex min-h-11 w-max max-w-[85vw] -translate-x-1/2 items-center justify-center gap-2 text-xs [@media(max-height:420px)]:hidden"
        >
          <span>↑</span> Deslize para cima ou toque à direita
        </motion.p>
      </div>
    </section>
  );
}
