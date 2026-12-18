"use client";

import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import styles from "./contador-flip.module.css";
import { TempoDaCena } from "./use-batida";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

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
  medida?: "hora" | "minuto";
  /** O que segue a medida enquanto conta ("2 horas em dupla"). */
  sufixoContando?: string;
  /** Símbolo central no mostrador analógico (padrão: "h" ou "min") */
  simboloMostrador?: string;
  /** Rótulo acessível do grupo do contador */
  ariaLabel?: string;
  /** Duração aproximada do suspense em ms (padrão ~2200ms) */
  duracaoMs?: number;
  /** Inicia a contagem ao montar ou quando ativo=true */
  ativo?: boolean;
  onConcluir?: () => void;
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

function PlacaDigito({ digito, anterior, virada }: {
  digito: string;
  anterior: string;
  virada: number;
}) {
  const mudando = Boolean(virada) && digito !== anterior;
  return (
    <div className={styles.modulo}>
      <div className={styles.cima}><b>{digito}</b></div>
      <div className={styles.baixo}><b>{mudando ? anterior : digito}</b></div>
      {mudando && (
        <div className={styles.folhas} key={virada}>
          <div className={styles.cima}><b>{anterior}</b></div>
          <div className={styles.baixo}><b>{digito}</b></div>
        </div>
      )}
      <i className={styles.eixo} />
    </div>
  );
}

const GRADUACOES = Array.from({ length: 31 }, (_, i) => (
  <path key={i} transform={`rotate(${-132 + i * 8.8} 50 50)`}
    d={i % 5 === 0 ? "M50 11v8" : "M50 12v4"}
    stroke={i % 5 === 0 ? "#555b46" : "#91957f"} strokeWidth={i % 5 === 0 ? 1.6 : .8} />
));

function Mostrador({ fracao, minutos, simbolo, marcos, total, proximoMarco, rever }: {
  fracao: number;
  minutos: boolean;
  simbolo?: string;
  marcos?: readonly number[];
  total: number;
  proximoMarco?: number;
  rever: (valor: number) => void;
}) {
  return (
    <div className={styles.aro}>
      <svg className={styles.mostrador} viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="45" fill="none" stroke="#73785b" strokeOpacity=".4" strokeWidth=".65" />
        {GRADUACOES}
        {marcos?.map(marco => <circle key={marco} cx="50" cy="23" r="1.7" fill="#657d34"
          transform={`rotate(${-132 + 264 * marco / total} 50 50)`} />)}
        <text x="50" y="78" textAnchor="middle" fill="#575f49" fontSize="10">{simbolo ?? (minutos ? "min" : "h")}</text>
        <g className={styles.agulha} style={{ transform: `rotate(${-132 + 264 * fracao}deg)` }}>
          <path d="M49 13.5Q50 11 51 14l1.4 37-1 10.5h-2.8l-1-10.5Z" fill="#34452a" />
          <path d="M50 15v40" stroke="#8e9b68" strokeWidth="1" />
        </g>
        <circle cx="50" cy="50" r="4.2" fill="#3e4832" />
        <circle cx="50" cy="49.5" r="2.25" fill="#d2b46b" />
      </svg>
      {proximoMarco !== undefined && (
        <Button variant={null} size={null} className={styles.rever}
          aria-label={`Rever o marco de ${proximoMarco} ${minutos ? "minutos" : "horas"}`}
          onClick={() => rever(proximoMarco)} />
      )}
    </div>
  );
}

/**
 * Contador mecânico estilo relógio flip analógico com casas monoespaçadas fixas,
 * meia placa tombando sobre o eixo central com sombra na dobra.
 */
export function ContadorFlip({
  valor,
  casas = 2,
  marcos,
  onMarco,
  parado = false,
  unidade,
  medida,
  sufixoContando = "em dupla",
  simboloMostrador,
  ariaLabel,
  duracaoMs = 2200,
  ativo = true,
  onConcluir,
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
    atual: ativo && !parado ? 0 : valor,
    anterior: ativo && !parado ? 0 : valor,
    tick: 0,
    concluido: !ativo || parado,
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
  const legenda = !medida || estado.atual === valor
    ? unidade
    : `${medida}${estado.atual === 1 ? "" : "s"} ${sufixoContando}`;
  const proximoMarco = estado.concluido && marcos?.length
    ? marcos.find(marco => marco > estado.atual) ?? (estado.atual === valor ? marcos[0] : valor)
    : undefined;
  function rever(novo: number) {
    setEstado(antes => ({
      ...antes, anterior: antes.atual, atual: novo, tick: parado ? 0 : antes.tick + 1, duracaoStepMs: 380,
    }));
    onMarcoRef.current?.(novo);
  }
  return (
    <div
      role="group"
      data-valor={estado.atual}
      aria-label={ariaLabel ?? "Contador do tempo em dupla"}
      className={cn(
        "flex flex-col items-center",
        className,
      )}
    >
      <div className={styles.caixa} data-parado={parado || undefined}
        style={{ "--casas": casas, "--virada": `${estado.duracaoStepMs}ms` } as CSSProperties}>
        <Mostrador fracao={valor > 0 ? estado.atual / valor : 1}
          minutos={medida === "minuto"} simbolo={simboloMostrador} marcos={marcos} total={valor} proximoMarco={proximoMarco} rever={rever} />
        <div className={styles.registro} role="img"
          aria-label={`${estado.concluido ? estado.atual : valor} ${(estado.concluido ? legenda : unidade) ?? ""}`.trim()}>
          {Array.from({ length: casas }, (_, i) => (
            <PlacaDigito key={i} digito={strAtual[i]} anterior={strAnterior[i]} virada={estado.tick} />
          ))}
        </div>
      </div>

      {legenda && (
        <p aria-hidden className="mt-4 font-sans text-xl font-medium tracking-tight text-current sm:text-2xl">
          {legenda}
        </p>
      )}
    </div>
  );
}
