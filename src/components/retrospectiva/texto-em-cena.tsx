"use client";

import { AnimatePresence, motion, useIsPresent } from "motion/react";
import type { ReactNode } from "react";
import styles from "./narrativa.module.css";

export const CURVA_LEITURA = [0.19, 0.78, 0.21, 1] as const;

/** A linha inteira se forma a partir de sua própria base, sem deslocar a página. */
export function LinhaRevelada({
  children,
  atraso = 0,
  visivel = true,
  parado = false,
}: {
  children: ReactNode;
  atraso?: number;
  visivel?: boolean;
  parado?: boolean;
}) {
  return (
    <span
      className={styles.recorte}
      data-visivel={visivel}
      data-parado={parado || undefined}
    >
      <span
        className={styles.impressao}
        style={{ animationDelay: `${atraso}s` }}
      >
        {children}
      </span>
    </span>
  );
}

/** Reserva a linha de leitura durante a troca. Só a frase atual é anunciada. */
export function LegendaMovel({
  texto,
  parado,
  children,
}: {
  texto: string;
  parado: boolean;
  children?: ReactNode;
}) {
  return (
    <span className={styles.legendaMovel}>
      <span className="sr-only">{texto}</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={texto}
          aria-hidden="true"
          className={styles.folhaLegenda}
          initial={{ y: parado ? 0 : "100%", opacity: parado ? 1 : 0 }}
          animate={{
            y: 0,
            opacity: 1,
            transition: {
              delay: parado ? 0 : 0.14,
              duration: parado ? 0 : 0.54,
              ease: CURVA_LEITURA,
            },
          }}
          exit={{
            y: parado ? 0 : "-85%",
            opacity: 0,
            transition: { duration: parado ? 0 : 0.2 },
          }}
        >
          {children ?? texto}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Batida({
  children,
  parado,
}: {
  children: ReactNode;
  parado: boolean;
}) {
  const presente = useIsPresent();
  return (
    <motion.div
      className={styles.batida}
      aria-hidden={!presente || undefined}
      inert={!presente}
      initial={{ opacity: parado ? 1 : 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: parado ? 0 : 0.16, duration: parado ? 0 : 0.32 }}
      exit={{ opacity: 0, transition: { duration: parado ? 0 : 0.2 } }}
    >
      {children}
    </motion.div>
  );
}

export function TrocaDeBatida({
  passo,
  parado,
  children,
}: {
  passo: number;
  parado: boolean;
  children: ReactNode;
}) {
  if (parado) {
    return (
      <div className={styles.pilha}>
        <div className={styles.batida}>{children}</div>
      </div>
    );
  }
  return (
    <div className={styles.pilha}>
      <AnimatePresence initial={false}>
        <Batida key={passo} parado={parado}>
          {children}
        </Batida>
      </AnimatePresence>
    </div>
  );
}

/** Duas frases podem compartilhar uma palavra, preservando seu percurso entre cenas. */
export function PalavraEmComum({
  palavra,
  grupo,
  parado,
}: {
  palavra: string;
  grupo: string;
  parado: boolean;
}) {
  return (
    <motion.span
      className="inline-block"
      layout={parado ? undefined : "position"}
      layoutId={parado ? undefined : `retro-${grupo}-${palavra}`}
      transition={{ layout: { duration: 0.72, ease: CURVA_LEITURA } }}
    >
      {palavra}
    </motion.span>
  );
}
