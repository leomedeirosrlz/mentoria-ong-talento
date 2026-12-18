"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface CirculoCanetaProps {
  /** Controla o desenho progressivo do traço (0 -> 1) */
  visivel?: boolean;
  parado?: boolean;
  cor?: string;
  espessura?: number;
  atraso?: number;
  duracao?: number;
  className?: string;
}

// Traço orgânico fechado com pequena emenda onde a caneta passa um pouco do ponto inicial
export const PATH_CIRCULO_CANETA =
  "M 34 26 C 72 6, 178 4, 218 24 C 248 39, 248 79, 212 94 C 168 111, 56 112, 22 90 C -2 74, 2 34, 42 18 C 72 6, 118 5, 146 11";

export function CirculoCaneta({
  visivel = true,
  parado = false,
  cor = "#FFD633",
  espessura = 3.2,
  atraso = 0,
  duracao = 0.85,
  className,
}: CirculoCanetaProps) {
  const reduzido = useMovimentoReduzido();
  const estatico = parado || reduzido;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 256 118"
      preserveAspectRatio="none"
      className={cn(
        "pointer-events-none size-full select-none overflow-visible",
        className,
      )}
    >
      {estatico ? (
        <path
          d={PATH_CIRCULO_CANETA}
          fill="none"
          stroke={cor}
          strokeWidth={espessura}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: visivel ? 1 : 0 }}
        />
      ) : (
        <motion.path
          d={PATH_CIRCULO_CANETA}
          fill="none"
          stroke={cor}
          strokeWidth={espessura}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={
            visivel
              ? { pathLength: 1, opacity: 1 }
              : { pathLength: 0, opacity: 0 }
          }
          transition={{
            pathLength: {
              duration: duracao,
              delay: atraso,
              ease: [0.32, 0.08, 0.24, 1],
            },
            opacity: {
              duration: 0.16,
              delay: atraso,
            },
          }}
        />
      )}
    </svg>
  );
}

/**
 * Desenha o MESMO traço de caneta com emenda em um Canvas 2D (para exportação PNG 1:1 com a prévia).
 */
export function desenharCirculoCanetaCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  largura: number,
  altura: number,
  cor = "#FFD633",
  espessura = 7,
) {
  ctx.save();
  ctx.translate(cx - largura * 0.5, cy - altura * 0.5);
  ctx.scale(largura / 256, altura / 118);

  const path = new Path2D(PATH_CIRCULO_CANETA);
  ctx.strokeStyle = cor;
  ctx.lineWidth = espessura * (256 / Math.max(largura, 1));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(path);
  ctx.restore();
}
