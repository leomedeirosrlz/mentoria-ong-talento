"use client";

import { motion } from "motion/react";
import styles from "./cenas-agregadas.module.css";

const PONTAS = "M50 5 64 33 96 38 73 61 78 94 50 78 21 94 27 61 4 38 36 33Z";

/** Estrela dobrada em papel: as facetas claras são as dobras. Apagada, fica
 *  só o contorno de papel. */
export function EstrelaDePapel({ acesa }: { acesa: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path
        fill={acesa ? "#eea728" : "#deb650"}
        stroke={acesa ? "#eea728" : "currentColor"}
        strokeWidth="3"
        strokeLinejoin="round"
        d={PONTAS}
      />
      {acesa && (
        <g fill="#ffe16e">
          <path d="M50 5 50 52 36 33Z M96 38 50 52 64 33Z M78 94 50 52 73 61Z M21 94 50 52 50 78Z M4 38 50 52 27 61Z" />
          <path
            fill="#fff6c4"
            d="M36 33 50 5 47 19 39 37 4 38Z M50 52 64 33 96 38 66 36Z"
          />
        </g>
      )}
    </svg>
  );
}

/** Quanto de cada uma das cinco estrelas a média acende (0 a 1). */
export function preenchimentoDasEstrelas(media: number): number[] {
  const nota = Math.max(0, Math.min(5, media));
  return Array.from({ length: 5 }, (_, i) =>
    Math.round(Math.max(0, Math.min(1, nota - i)) * 100) / 100,
  );
}

/** Cinco estrelas de papel para a nota média. Elas chegam em voo, uma de
 *  cada vez, como o avião de papel: saem de baixo girando e pousam no lugar.
 *  A última pode acender só em parte. */
export function EstrelasDaNota({
  media,
  atraso = 0.55,
  parado,
}: {
  media: number;
  atraso?: number;
  parado: boolean;
}) {
  const partes = preenchimentoDasEstrelas(media);
  return (
    <div className={styles.estrelasNota} aria-hidden>
      {partes.map((parte, i) => {
        const pouso = i % 2 ? 7 : -7;
        return (
          <motion.span
            key={i}
            className={styles.estrelaNota}
            initial={parado ? false : { opacity: 0, x: -38, y: 46, rotate: -70, scale: 0.4 }}
            animate={{ opacity: 1, x: 0, y: 0, rotate: pouso, scale: 1 }}
            transition={
              parado
                ? { duration: 0 }
                : {
                    delay: atraso + i * 0.16,
                    type: "spring",
                    stiffness: 210,
                    damping: 15,
                    mass: 0.8,
                  }
            }
          >
            <EstrelaDePapel acesa={false} />
            {parte > 0 && (
              <span
                className={styles.estrelaAcesa}
                style={{ clipPath: `inset(0 ${(1 - parte) * 100}% 0 0)` }}
              >
                <EstrelaDePapel acesa />
              </span>
            )}
          </motion.span>
        );
      })}
    </div>
  );
}
