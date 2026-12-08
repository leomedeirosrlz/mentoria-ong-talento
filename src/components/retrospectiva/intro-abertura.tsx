"use client";

import { useMovimentoReduzido } from "./use-movimento-reduzido";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { motion } from "motion/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { Button } from "@/components/ui/button";
import { PATH_CIRCULO_CANETA } from "./circulo-caneta";
import styles from "./intro-abertura.module.css";

export type FaseAbertura = "formando" | "repouso" | "ponto" | "convite";

interface Props {
  nome: string;
  comecando: boolean;
  mesInicio?: string;
  onFaseChange: (fase: FaseAbertura) => void;
  onComecar: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}

const LOGO = "/email/logo-realiza-branco.png";
const FAIXAS = [0, 1, 2, 3];

export function IntroAbertura({
  nome,
  comecando,
  mesInicio,
  onFaseChange,
  onComecar,
  onRipple,
}: Props) {
  const [fase, setFase] = useState<FaseAbertura>("formando");
  const raiz = useRef<HTMLElement>(null);
  const marca = useRef<HTMLDivElement>(null);
  const destino = useRef<HTMLSpanElement>(null);
  const pingo = useRef<HTMLSpanElement>(null);
  const reduzido = useMovimentoReduzido();
  const temporizadores = useRef<number[]>([]);
  const voo = useRef<Animation | null>(null);
  const limpar = useCallback(() => {
    temporizadores.current.forEach((id) => window.clearTimeout(id));
    temporizadores.current = [];
    voo.current?.cancel();
    voo.current = null;
  }, []);
  const mudar = useCallback(
    (nova: FaseAbertura) => {
      setFase(nova);
      onFaseChange(nova);
    },
    [onFaseChange],
  );
  const mostrarConvite = useCallback(() => {
    limpar();
    mudar("convite");
  }, [limpar, mudar]);

  useEffect(() => {
    if (reduzido) {
      const id = window.setTimeout(mostrarConvite, 0);
      return () => window.clearTimeout(id);
    }
    // A caixa da pergunta existe durante a formação. O pingo aterrissa na pontuação
    // real mesmo quando a quebra de linha, o mês ou o tamanho da janela muda.
    function entregarPonto() {
      const palco = raiz.current?.getBoundingClientRect();
      const logo = marca.current?.getBoundingClientRect();
      const interrogacao = destino.current?.getBoundingClientRect();
      if (!palco || !logo || !interrogacao || !pingo.current) {
        mostrarConvite();
        return;
      }
      const x = logo.left - palco.left + logo.width * 0.7467;
      const y = logo.top - palco.top + logo.height * 0.8715;
      const fimX = interrogacao.left - palco.left + interrogacao.width * 0.44;
      const fimY = interrogacao.top - palco.top + interrogacao.height * 0.81;
      const raio = Math.max(3, logo.height * 0.12);
      pingo.current.style.width = pingo.current.style.height = `${raio * 2}px`;
      const arco = Math.min(70, Math.max(22, Math.abs(fimX - x) * 0.3));
      voo.current = pingo.current.animate(
        Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          const xx = x + (fimX - x) * t,
            yy = y + (fimY - y) * t - Math.sin(t * Math.PI) * arco;
          return {
            transform: `translate(${xx - raio}px,${yy - raio}px) scale(${1 - 0.23 * t})`,
            opacity: t === 1 ? 0.2 : 1,
          };
        }),
        { duration: 570, easing: "cubic-bezier(.42,0,.17,1)", fill: "both" },
      );
      mudar("ponto");
    }
    temporizadores.current = [
      window.setTimeout(() => mudar("repouso"), 740),
      window.setTimeout(entregarPonto, 1240),
      window.setTimeout(mostrarConvite, 1810),
    ];
    return limpar;
  }, [reduzido, limpar, mudar, mostrarConvite]);

  const convite = fase === "convite";
  const emVoo = fase === "ponto";
  const mes = mesInicio?.trim();
  const destaque = comecando ? "primeiro encontro" : mes || "começo";
  const frase = comecando
    ? "bora guardar seu"
    : mes
      ? "bora voltar a"
      : "bora voltar ao";
  return (
    <section
      ref={raiz}
      data-fase={fase}
      aria-label="Abertura da retrospectiva"
      onClick={(e) => {
        if (!convite) {
          e.stopPropagation();
          mostrarConvite();
        }
      }}
      className={styles.raiz}
    >
      <div
        ref={marca}
        className={styles.marca}
        role="img"
        aria-label="Realiza.vc"
        aria-hidden={convite || emVoo}
      >
        {FAIXAS.map((i) => (
          <div
            key={i}
            aria-hidden="true"
            className={styles.faixa}
            style={
              {
                clipPath: `inset(${i * 25}% 0 ${(3 - i) * 25}% 0)`,
                "--desvio": `${(i % 2 ? 1 : -1) * (34 + i * 5)}px`,
                "--atraso": `${i * 44}ms`,
              } as CSSProperties
            }
          >
            <span
              className={styles.tintaLogo}
              style={{ backgroundImage: `url(${LOGO})` }}
            />
          </div>
        ))}
      </div>
      <span ref={pingo} aria-hidden="true" className={styles.pingo} />
      <div className={styles.convite} aria-hidden={!convite} inert={!convite}>
        <div className={styles.voz}>
          <span aria-hidden="true">
            <LizaBlob estado="aberto" tamanho={34} />
          </span>
          <span>{nome},</span>
        </div>
        <h1 className={styles.pergunta}>
          <span className={styles.frase}>{frase}</span>{" "}
          <span className={styles.lembranca}>
            <span className={styles.mes}>
              <motion.span
                layoutId={
                  mes && !comecando && (convite || emVoo)
                    ? "mes-da-lembranca"
                    : undefined
                }
                className="inline-block"
              >
                {destaque}
              </motion.span>
              <svg
                aria-hidden="true"
                viewBox="0 0 256 118"
                preserveAspectRatio="none"
                className={styles.circulo}
              >
                <path
                  d={PATH_CIRCULO_CANETA}
                  pathLength={1}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span ref={destino} className={styles.interrogacao}>
              ?
            </span>
          </span>
        </h1>
        <Button
          type="button"
          variant="ghost"
          aria-label="Começar a retrospectiva"
          data-no-story-tap="true"
          tabIndex={convite ? 0 : -1}
          onClick={(e) => {
            e.stopPropagation();
            onRipple(e.clientX, e.clientY, 0.6);
            onComecar();
          }}
          className={`${styles.acao} h-auto min-h-11 justify-start gap-3 rounded-none border-0 p-0 text-sm font-normal text-[#e4f79b] hover:bg-transparent hover:text-white`}
        >
          <span aria-hidden="true" className={styles.seta}>
            ↑
          </span>{" "}
          Toque ou deslize para começar
        </Button>
      </div>
    </section>
  );
}
