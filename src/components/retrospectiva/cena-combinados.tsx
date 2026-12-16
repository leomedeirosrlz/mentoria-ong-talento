"use client";

import { ConclusaoDaCena } from "./conclusao-da-cena";
import {
  useEffect,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { ArrowLeft, ArrowUp, Check, Circle } from "@phosphor-icons/react";
import type { CombinadoStory } from "@/lib/retrospectiva-stories";
import { dividirTexto } from "@/lib/retrospectiva-paginas";
import { eixoDaFolha, useFolhear } from "@/lib/use-folhear";
import { LinhaRevelada } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./pessoais.module.css";

const ASSENTAR_PILHA = [1400] as const;
type Sentido = 1 | -1;
type Arrasto = {
  id: number;
  x: number;
  y: number;
  largura: number;
  inicio: number;
  sentido: Sentido | null;
  eixo: "x" | "y" | null;
};

// A beirada começa no canto inferior direito. A mesma curva recorta a frente
// e delimita o verso que ganha luz enquanto o papel se afasta da pilha.
function curvaDaFolha(t: number) {
  const arco = Math.sin(Math.PI * Math.pow(t, .73));
  const topo = 1 - arco * .045;
  const base = 1 - arco * .29;
  const meio = (topo + base) / 2 + arco * .05;
  const espessura = arco * .12;
  const curva = `Q ${meio} .48 ${base} 1`;
  return {
    frente: `M 0 0 H ${topo} ${curva} H 0 Z`,
    verso: `M ${topo} 0 ${curva} Q ${meio + espessura * 2} .52 ${topo + espessura * 0.2} 0 Z`,
  };
}

function Papel({
  item,
  indice,
  total,
}: {
  item: CombinadoStory & { parte: number; partes: number };
  indice: number;
  total: number;
}) {
  const feito = item.status === "feito";
  return (
    <div className={styles.papel} data-situacao={item.status} data-folha={indice % 3}>
      <div className={styles.cabecaPapel}>
        <span>
          {feito ? <Check aria-hidden weight="bold" /> : <Circle aria-hidden />}{" "}
          {feito ? "Cumprido" : "Em aberto"}
        </span>
        <span>
          {item.partes > 1 && `p. ${item.parte}/${item.partes} · `}
          {String(indice + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
      </div>
      <p
        className={styles.tituloPapel}
        data-longo={item.titulo.length > 45 || undefined}
      >
        {item.titulo}
      </p>
      <i className={styles.canto} />
    </div>
  );
}

function chamada(quantidade: number, feito: boolean) {
  if (feito)
    return quantidade === 1
      ? "Um combinado saiu do papel."
      : `${quantidade} combinados saíram do papel.`;
  return quantidade === 1
    ? "Um combinado segue em aberto."
    : `${quantidade} combinados seguem em aberto.`;
}

export function CenaCombinados({ itens, parado, onContinuar, individual, conclusao }: {
  individual?: {feitos:number;total:number};
  /** A frase que comenta quantos saíram do papel, sob a chamada. */
  conclusao?: string | null;
  itens: CombinadoStory[];
  parado: boolean;
  onContinuar: () => void;
}) {
  // Uma nota longa continua na próxima folha sem virar outro combinado.
  const ordenados = useMemo(() => [
      ...itens.filter((i) => i.status === "feito"),
      ...itens.filter((i) => i.status === "em_aberto"),
    ], [itens]);
  const notas = useMemo(() => ordenados.flatMap((item, numero) => {
    const partes = dividirTexto(item.titulo, 78);
    return partes.map((titulo,i) => ({ ...item, numero, titulo, parte: i+1, partes: partes.length }));
  }), [ordenados]);
  const quantidadeFeita = ordenados.filter((n) => n.status === "feito").length;
  const [indice, setIndice] = useState(0);
  const pilhaRef = useRef<HTMLDivElement>(null);
  const [sentido, setSentido] = useState<Sentido>(1);
  const arrasto = useRef<Arrasto | null>(null);
  const animacao = useRef<ReturnType<typeof animate<number>> | null>(null);
  const progresso = useMotionValue(0);
  const dobra = useTransform(progresso, curvaDaFolha);
  const frente = useTransform(dobra, (curva) => curva.frente);
  const verso = useTransform(dobra, (curva) => curva.verso);
  const percurso = useMotionValue({ vertical: false, largura: 300, ateBorda: 700 });
  const voo = useTransform(() => {
    const t = progresso.get();
    if (!t) return "none";
    const { largura, ateBorda, vertical } = percurso.get();
    const arco = Math.sin(Math.PI * t);
    const distancia = largura * .8 * t + (ateBorda - largura * .8) * t ** 2.7;
    const desvio = largura * (.17 * arco + .21 * t);
    const x = vertical ? desvio : -distancia;
    const y = vertical ? -distancia : -desvio;
    return `translate3d(${x}px,${y}px,${largura * .18 * arco}px) rotateZ(${(vertical ? 21 : -26) * t}deg) rotateX(${(vertical ? 35 : -11) * arco}deg) rotateY(${(vertical ? 12 : -32) * arco}deg)`;
  });
  const sombra = useTransform(progresso, [0, .20, .60, 1], [0, .26, .10, 0]);
  const medirVoo = useCallback((eixo: "x" | "y") => {
    const r = pilhaRef.current?.getBoundingClientRect();
    if (!r) return;
    percurso.set({
      vertical: eixo === "y", largura: r.width,
      ateBorda: (eixo === "y" ? r.bottom : r.right) + r.width * .56 + 32,
    });
  }, [percurso]);
  const anguloDaPilha = useTransform(progresso, [0, 1], [-2.8, 0]);
  const alturaDaPilha = useTransform(progresso, [0, 1], [7, 0]);
  const trilho = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const recorte = `frente-${trilho}`;
  const luz = `verso-${trilho}`;
  const fase = useBatida(ASSENTAR_PILHA, parado);
  useEffect(
    () => () => {
      animacao.current?.stop();
    },
    [],
  );
  useLayoutEffect(() => {
    progresso.set(0);
  }, [indice, progresso]);

  const topo = sentido === -1 ? indice - 1 : indice;
  const porBaixo = topo + 1;
  const atual = notas[indice];
  const feito = atual?.status === "feito";
  const ultimo = indice === notas.length - 1;
  const podeFolhear = useCallback((d: Sentido, eixo: "x" | "y") =>
    Boolean(notas[indice + d]) || (ultimo && d === 1 && eixo === "y"), [indice, notas, ultimo]);
  const acomodar = useCallback(
    (direcao: Sentido, trocar: boolean) => {
      const origem = direcao === 1 ? 0 : 1;
      const destino = trocar ? 1 - origem : origem;
      function terminar() {
        animacao.current = null;
        if (trocar && ultimo && direcao === 1) {
          onContinuar();
          return;
        }
        if (trocar) setIndice((i) => i + direcao);
        setSentido(1);
        if (!trocar) progresso.set(0);
      }
      if (parado) {
        terminar();
        return;
      }
      animacao.current = animate(progresso, destino, {
        duration: (trocar ? .27 : .16) + .33 * Math.abs(destino - progresso.get()),
        ease: trocar && direcao === 1 ? [.30, .05, .66, .58] : [.18, .75, .2, 1],
        onComplete: terminar,
      });
    },
    [onContinuar, parado, progresso, ultimo],
  );

  const virar = useCallback(
    (d: Sentido, eixo: "x" | "y" = "x") => {
      if (animacao.current || arrasto.current || !podeFolhear(d, eixo)) return;
      medirVoo(eixo);
      progresso.set(d === 1 ? 0 : 1);
      setSentido(d);
      acomodar(d, true);
    },
    [acomodar, medirVoo, podeFolhear, progresso],
  );
  useFolhear(pilhaRef, notas.length > 0, virar, d => podeFolhear(d, "y"));

  function pressionar(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || animacao.current) return;
    arrasto.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      inicio: performance.now(),
      largura: e.currentTarget.clientWidth,
      sentido: null,
      eixo: null,
    };
  }
  function mover(e: PointerEvent<HTMLDivElement>) {
    const a = arrasto.current;
    if (!a || a.id !== e.pointerId) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    if (!a.sentido) {
      const eixo = eixoDaFolha(dx, dy);
      if (!eixo) return;
      a.eixo = eixo;
      const direcao = (eixo === "x" ? dx : dy) < 0 ? 1 : -1;
      if (!podeFolhear(direcao, eixo)) {
        arrasto.current = null;
        return;
      }
      a.sentido = direcao;
      medirVoo(eixo);
      if (!parado) setSentido(direcao);
      if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.stopPropagation();
    const distancia = Math.max(0, -(a.eixo === "x" ? dx : dy) * a.sentido);
    const t = Math.min(.76, distancia / Math.max(1, a.largura));
    if (!parado) progresso.set(a.sentido === 1 ? t : (1 - t) ** 2);
  }
  function soltar(e: PointerEvent<HTMLDivElement>, cancelado: boolean) {
    const a = arrasto.current;
    if (!a || a.id !== e.pointerId) return;
    arrasto.current = null;
    if (!a.sentido) return;
    const deslocamento = (a.eixo === "x" ? a.x - e.clientX : a.y - e.clientY) * a.sentido;
    const velocidade = deslocamento / Math.max(1, performance.now() - a.inicio);
    acomodar(
      a.sentido,
      !cancelado &&
        (deslocamento > Math.min(42, a.largura * 0.16) || (deslocamento > 18 && velocidade > 0.28)),
    );
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
  }
  if (!atual) return null;
  return (
    <section aria-label="Os combinados" className={styles.cena}>
      <div className={styles.estante}>
        <h2 className={styles.chamada} key={feito ? "feito" : "aberto"}>
          <LinhaRevelada parado={parado}>
            {individual ? feito ? individual.feitos === 1 ? "Você cumpriu um combinado." : `Você cumpriu ${individual.feitos} combinados.` : "O que você quer retomar?" : chamada(feito ? quantidadeFeita : ordenados.length - quantidadeFeita, feito)}
          </LinhaRevelada>
        </h2>
        {feito && <ConclusaoDaCena texto={conclusao} atraso={1.3} parado={parado} />}
        <div
          ref={pilhaRef}
          role="group"
          tabIndex={0}
          aria-label="Pilha de combinados"
          aria-describedby={`leitura-${trilho} dica-${trilho}`}
          data-no-story-tap="true"
          className={styles.pilha}
          onPointerDown={pressionar}
          onPointerMove={mover}
          onPointerUp={(e) => soltar(e, false)}
          onPointerCancel={(e) => soltar(e, true)}
          onLostPointerCapture={(e) => {
            if (e.target === e.currentTarget) soltar(e, true);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            e.stopPropagation();
            virar(e.key === "ArrowRight" ? 1 : -1);
          }}
        >
          {notas[topo + 2] && (
            <div
              aria-hidden
              className={styles.terceira}
              data-situacao={notas[topo + 2].status}
              data-folha={(topo + 2) % 3}
            />
          )}
          {notas[porBaixo] && (
            <motion.div
              aria-hidden
              className={styles.segunda}
              style={{ rotate: anguloDaPilha, y: alturaDaPilha }}
            >
              <Papel item={notas[porBaixo]} indice={notas[porBaixo].numero} total={ordenados.length} />
            </motion.div>
          )}
          <motion.div aria-hidden className={styles.sombraSolta} style={{ opacity: parado ? 0 : sombra }} />
          <motion.div
            aria-hidden
            className={styles.solta}
            style={{ transform: parado ? "none" : voo }}
          >
            <div className={styles.frente} style={{ clipPath: `url(#${recorte})` }}>
              <Papel item={notas[topo]} indice={notas[topo].numero} total={ordenados.length} />
            </div>
            <svg className={styles.dobra} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
              <defs>
                <clipPath id={recorte} clipPathUnits="objectBoundingBox">
                  <motion.path d={frente} />
                </clipPath>
                <linearGradient
                  id={luz}
                  x1="0"
                  y1=".65"
                  x2="1"
                  y2=".35"
                  gradientUnits="objectBoundingBox"
                >
                  <stop stopColor="#6e7040" />
                  <stop offset=".32" stopColor="#c6c78f" />
                  <stop offset=".65" stopColor="#f8f2d0" />
                  <stop offset=".91" stopColor="#e3dda4" />
                  <stop offset="1" stopColor="#aaa573" />
                </linearGradient>
              </defs>
              <motion.path
                d={verso}
                transform="translate(.018 .006)"
                fill="#384327"
                opacity=".21"
              />
              <motion.path d={verso} fill={`url(#${luz})`} />
            </svg>
          </motion.div>
        </div>
        <p id={`leitura-${trilho}`} aria-live="polite" aria-atomic="true" className="sr-only">
          Combinado {atual.numero + 1} de {ordenados.length}. {atual.titulo}.{" "}
          {feito ? "Cumprido." : "Em aberto."}
        </p>
        <div className={styles.legendaPilha} id={`dica-${trilho}`}>
          {!feito && <p>Dá para retomar no seu tempo.</p>}
          <small data-visivel={fase > 0}>
            {ultimo ? <ArrowUp aria-hidden /> : <ArrowLeft aria-hidden />}
            {ultimo ? "Deslize pra cima pra continuar" : "Arraste o papel pra virar"}
          </small>
        </div>
      </div>
    </section>
  );
}
