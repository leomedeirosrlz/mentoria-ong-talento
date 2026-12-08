"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { TempoDaCena } from "./use-batida";
import { cn } from "@/lib/utils";

interface ContadorFlipProps {
  /** Valor inteiro alvo (ex: 38) */
  valor: number;
  /** Número fixo de casas decimais reservado desde o início (ex: 2 para 38) */
  casas?: number;
  marcos?: readonly number[];
  onMarco?: (valor: number) => void;
  parado?: boolean;
  /** Rótulo fixo ao lado ou abaixo (ex: "horas em dupla") */
  unidade?: string;
  /** Duração aproximada do suspense em ms (padrão ~2200ms) */
  duracaoMs?: number;
  /** Inicia a contagem ao montar ou quando ativo=true */
  ativo?: boolean;
  onConcluir?: () => void;
  onClickPular?: () => void;
  className?: string;
}

/** Instantes absolutos em ms. A última placa fecha no tempo pedido, inclusive nas dezenas exatas. */
export function gerarSequenciaSuspense(alvo: number, duracaoMs: number) {
  if (alvo <= 1) return [{ valor: alvo, instante: 0 }];
  const fimRapido = Math.max(0, alvo - Math.min(5, alvo % 10 || 5));
  const quantidade = Math.min(9, fimRapido);
  const passos = Array.from({ length: quantidade }, (_, i) => ({
    valor: Math.round(((i + 1) * fimRapido) / quantidade),
    peso: 0.8,
  }));
  for (let valor = fimRapido + 1; valor <= alvo; valor++) {
    passos.push({ valor, peso: 1.45 ** (valor - fimRapido - 1) });
  }
  const pesoTotal = passos.reduce((soma, passo) => soma + passo.peso, 0);
  let pesoAcumulado = 0;
  return passos.map((passo) => {
    pesoAcumulado += passo.peso;
    return {
      valor: passo.valor,
      instante: Math.round((duracaoMs * pesoAcumulado) / pesoTotal),
    };
  });
}

/** Pausa dentro da sequência, mantendo o último número nas placas entre os marcos. */
export function sequenciaComMarcos(total: number, marcos: readonly number[], duracaoTrecho: number) {
  const passos = [];
  let anterior = 0;
  let inicio = 0;
  for (const fim of [...marcos, total]) {
    const trecho = gerarSequenciaSuspense(fim - anterior, duracaoTrecho);
    for (const passo of trecho) passos.push({ valor: anterior + passo.valor, instante: inicio + passo.instante });
    anterior = fim;
    inicio = passos[passos.length - 1].instante + 2200;
  }
  return passos;
}

function PlacaDigito({
  digito,
  anterior,
  flipKey,
  travado,
  duracaoFlipSeg,
}: {
  digito: string;
  anterior: string;
  flipKey: number;
  travado: boolean;
  duracaoFlipSeg: number;
}) {
  const mudando = digito !== anterior && flipKey > 0;

  return (
    <div
      className="relative h-[clamp(5rem,min(31vw,17dvh),9.6rem)] w-[clamp(3.5rem,min(22vw,12dvh),6.9rem)] select-none"
      style={{ perspective: "760px" }}
    >
      {/* Metade superior estática (mostra o próximo dígito atrás da aba que vai tombar) */}
      <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-md border-x border-t border-white/14 bg-[#30332a]">
        <div
          className={cn(
            "flex h-[200%] w-full items-center justify-center font-mono text-[clamp(3.5rem,min(21vw,12dvh),6.9rem)] font-bold leading-none tabular-nums transition-colors duration-300",
            travado ? "text-[var(--cor-placa,#ffd531)]" : "text-[var(--cor-placa,#faf7ea)]",
          )}
        >
          {digito}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-black/35 to-transparent" />
      </div>

      {/* Metade inferior estática (translateY(-50%) usa a altura do próprio elemento -> encaixe exato na dobra) */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-md border-x border-b border-white/10 bg-[#272a24] shadow-[0_14px_30px_rgba(19,23,15,0.24)]">
        <div
          className={cn(
            "flex h-[200%] w-full -translate-y-1/2 items-center justify-center font-mono text-[clamp(3.5rem,min(21vw,12dvh),6.9rem)] font-bold leading-none tabular-nums transition-colors duration-300",
            travado ? "text-[var(--cor-placa,#ffd531)]" : "text-[var(--cor-placa,#f3f4ef)]",
          )}
        >
          {mudando ? anterior : digito}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/40 to-transparent" />
      </div>

      {/* Meia placa superior tombando para trás sobre o eixo central */}
      {mudando && (
        <motion.div
          key={`top-${flipKey}`}
          initial={{ rotateX: 0 }}
          animate={{ rotateX: -90 }}
          transition={{
            duration: duracaoFlipSeg * 0.5,
            ease: [0.45, 0.05, 0.85, 0.45],
          }}
          style={{
            transformOrigin: "50% 100%",
            backfaceVisibility: "hidden",
          }}
          className="absolute inset-x-0 top-0 z-20 h-1/2 overflow-hidden rounded-t-md border-x border-t border-white/16 bg-[#373a2f]"
        >
          <div className="flex h-[200%] w-full items-center justify-center font-mono text-[clamp(3.5rem,min(21vw,12dvh),6.9rem)] font-bold leading-none tabular-nums text-[var(--cor-placa,#f3f4ef)]">
            {anterior}
          </div>
          {/* Sombra progressiva na dobra enquanto a placa tomba */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.55 }}
            transition={{ duration: duracaoFlipSeg * 0.5 }}
            className="pointer-events-none absolute inset-0 bg-black"
          />
        </motion.div>
      )}

      {/* Meia placa inferior recebendo a queda com leve amortecimento mecânico */}
      {mudando && (
        <motion.div
          key={`bot-${flipKey}`}
          initial={{ rotateX: 90 }}
          animate={{ rotateX: 0 }}
          transition={{
            duration: duracaoFlipSeg * 0.5,
            delay: duracaoFlipSeg * 0.48,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{
            transformOrigin: "50% 0%",
            backfaceVisibility: "hidden",
          }}
          className="absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden rounded-b-md border-x border-b border-white/12 bg-[#2b2e25]"
        >
          <div className="flex h-[200%] w-full -translate-y-1/2 items-center justify-center font-mono text-[clamp(3.5rem,min(21vw,12dvh),6.9rem)] font-bold leading-none tabular-nums text-[var(--cor-placa,#ffd531)]">
            {digito}
          </div>
          <motion.div
            initial={{ opacity: 0.45 }}
            animate={{ opacity: 0 }}
            transition={{
              duration: duracaoFlipSeg * 0.5,
              delay: duracaoFlipSeg * 0.48,
            }}
            className="pointer-events-none absolute inset-0 bg-black"
          />
        </motion.div>
      )}

      {/* Filete da dobradiça central + brilho sutil quando a placa trava no resultado */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2 bg-black/65 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
      />
      {travado && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.6 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 z-30 rounded-md ring-2 ring-[#ffd531]/80"
        />
      )}
    </div>
  );
}

/**
 * Contador mecânico estilo relógio flip analógico com casas monoespaçadas fixas,
 * meia placa tombando sobre o eixo central com sombra na dobra e toque para adiantar.
 */
export function ContadorFlip({
  valor,
  casas = 2,
  marcos,
  onMarco,
  parado = false,
  unidade,
  duracaoMs = 2200,
  ativo = true,
  onConcluir,
  onClickPular,
  className,
}: ContadorFlipProps) {
  const sequencia = useMemo(
    () => marcos ? sequenciaComMarcos(valor, marcos, duracaoMs) : gerarSequenciaSuspense(valor, duracaoMs),
    [valor, marcos, duracaoMs],
  );

  const [estado, setEstado] = useState<{
    atual: number;
    anterior: number;
    tick: number;
    concluido: boolean;
    duracaoStepMs: number;
  }>({
    atual: ativo ? 0 : valor,
    anterior: ativo ? 0 : valor,
    tick: 0,
    concluido: !ativo,
    duracaoStepMs: 120,
  });

  const tempo = useContext(TempoDaCena);
  const inicio = useRef(0);
  const concluidoRef = useRef(false);
  const onConcluirRef = useRef(onConcluir);
  const onMarcoRef = useRef(onMarco);

  useEffect(() => {
    onConcluirRef.current = onConcluir;
    onMarcoRef.current = onMarco;
  }, [onConcluir, onMarco]);

  const concluirAgora = useCallback(() => {
    const fim = inicio.current + (sequencia.at(-1)?.instante ?? 0);
    if (tempo && tempo.get() < fim) tempo.set(fim);
    if (!concluidoRef.current) {
      concluidoRef.current = true;
      setEstado({
        atual: valor,
        anterior: valor,
        tick: 0,
        concluido: true,
        duracaoStepMs: 220,
      });
      onConcluirRef.current?.();
    }
    onClickPular?.();
  }, [tempo, sequencia, valor, onClickPular]);

  useEffect(() => {
    if (!ativo) return;

    const reduzido =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduzido || parado) {
      concluidoRef.current = true;
      queueMicrotask(() => {
        setEstado({
          atual: valor,
          anterior: valor,
          tick: 0,
          concluido: true,
          duracaoStepMs: 120,
        });
        onConcluirRef.current?.();
      });
      return;
    }

    if (!tempo) return;
    concluidoRef.current = false;
    inicio.current = tempo.get();
    let proximo = 0;
    return tempo.on("change", (agora) => {
      if (concluidoRef.current) return;
      while (proximo < sequencia.length && agora - inicio.current >= sequencia[proximo].instante) {
        const passo = sequencia[proximo];
        const intervalo = passo.instante - (sequencia[proximo - 1]?.instante ?? 0);
        const ultimo = ++proximo === sequencia.length;
        setEstado((prev) => ({
          atual: passo.valor, anterior: prev.atual, tick: prev.tick + 1, concluido: ultimo,
          duracaoStepMs: Math.min(360, Math.max(95, intervalo * 0.92)),
        }));
        if (marcos?.includes(passo.valor)) onMarcoRef.current?.(passo.valor);
        if (ultimo) {
          concluidoRef.current = true;
          onConcluirRef.current?.();
        }
      }
    });
  }, [ativo, sequencia, valor, tempo, marcos, parado]);

  const strAtual = String(estado.atual).padStart(casas, "0");
  const strAnterior = String(estado.anterior).padStart(casas, "0");
  const duracaoFlipSeg = Math.max(
    0.09,
    Math.min(0.36, estado.duracaoStepMs / 1000),
  );

  return (
    <div
      role="button"
      tabIndex={0}
      data-no-story-tap="true"
      data-valor={estado.atual}
      aria-label={`${valor} ${unidade ?? ""}. Toque para mostrar imediatamente.`}
      onClick={concluirAgora}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          concluirAgora();
        }
      }}
      className={cn(
        "flex cursor-pointer flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd531] rounded-md",
        className,
      )}
    >
      {/* Largura fixa reservada desde o primeiro quadro: 1 e 8 ocupam o mesmo espaço */}
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-1.5"
      >
        {Array.from({ length: casas }, (_, i) => (
          <PlacaDigito
            key={i}
            digito={strAtual[i] ?? "0"}
            anterior={strAnterior[i] ?? "0"}
            flipKey={strAtual[i] !== strAnterior[i] ? estado.tick : 0}
            travado={estado.concluido}
            duracaoFlipSeg={duracaoFlipSeg}
          />
        ))}
      </div>

      {/* Unidade sempre firme e parada desde o início */}
      {unidade && (
        <p className="mt-4 font-sans text-xl font-medium tracking-tight text-current sm:text-2xl">
          {unidade}
        </p>
      )}
    </div>
  );
}
