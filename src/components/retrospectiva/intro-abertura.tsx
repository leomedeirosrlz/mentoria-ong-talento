"use client";

import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import { ArrowUp } from "@phosphor-icons/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { ABERTURA, suave } from "@/lib/retrospectiva-shader/formacao";
import { SAUDACAO_ABERTURA_MS } from "@/lib/retrospectiva-agregada-telas";
import { LinhaRevelada } from "./texto-em-cena";
import { TempoDaCena, useBatida } from "./use-batida";
import styles from "./intro-abertura.module.css";

const BATIDAS = [ABERTURA.foco, ABERTURA.revelar - ABERTURA.foco] as const;
// Com cumprimento, a frase espera a Liza pousar e dizer o nome.
const BATIDAS_COM_SAUDACAO = [...BATIDAS, SAUDACAO_ABERTURA_MS] as const;
export type FaseAbertura = "formando" | "convite";
const TAMANHO_LIZA_BASE = 56;

export function IntroAbertura({
  nome,
  comecando,
  revisita,
  parado,
  onFaseChange,
  papel = "jovem",
  convite,
  saudacao,
}: {
  nome: string;
  comecando: boolean;
  revisita: boolean;
  parado: boolean;
  onFaseChange: (fase: FaseAbertura) => void;
  papel?: "jovem" | "mentor";
  /** A abertura é só o convite: a marca se forma e dá lugar a esta frase. */
  convite?: [string, string];
  /** Fala da Liza ao pousar ("Oi, Bia!"), antes da frase do convite. */
  saudacao?: string;
}) {
  const imediato = parado || revisita;
  const batidas = saudacao ? BATIDAS_COM_SAUDACAO : BATIDAS;
  const batida = useBatida(batidas, imediato);
  const visivel = batida >= BATIDAS.length;
  const frase = batida >= batidas.length;
  const falando = !imediato && !!saudacao && visivel && !frase;
  const linhas = convite;
  const fim = useMotionValue<number>(ABERTURA.fim);
  const tempo = useContext(TempoDaCena);
  const t = imediato || !tempo ? fim : tempo;
  const origem = useRef<HTMLDivElement>(null);
  const pouso = useRef<HTMLDivElement>(null);
  const dx = useMotionValue(0),
    dy = useMotionValue(0),
    escalaPonto = useMotionValue(0.14);
  useLayoutEffect(() => {
    if (imediato) return;
    const de = origem.current,
      para = pouso.current;
    if (!de || !para) return;
    function medir() {
      const a = de!.getBoundingClientRect(),
        b = para!.getBoundingClientRect();
      dx.set(b.left + b.width / 2 - (a.left + a.width / 2));
      dy.set(b.top + b.height / 2 - (a.top + a.height / 2));
      escalaPonto.set(a.width / Math.max(1, b.width));
    }
    medir();
    let ativo = true;
    document.fonts?.ready.then(() => {
      if (ativo) medir();
    });
    if (typeof ResizeObserver === "undefined") {
      return () => {
        ativo = false;
      };
    }
    const obs = new ResizeObserver(medir);
    obs.observe(de);
    obs.observe(para);
    if (para.parentElement) obs.observe(para.parentElement);
    return () => {
      ativo = false;
      obs.disconnect();
    };
  }, [dx, dy, escalaPonto, imediato]);
  const viagem = useTransform(t, (ms) =>
    suave((ms - ABERTURA.soltar) / (ABERTURA.chegar - ABERTURA.soltar)),
  );
  const trajeto = useTransform(
    [viagem, dx, dy, escalaPonto],
    ([p, tx, ty, esc]: number[]) => {
      const arco = Math.sin(Math.PI * p);
      const s = esc + (1 - esc) * p;
      return `translate3d(${tx * p + arco * 15}px,${ty * p - arco * 47}px,0) rotate(${-14 * arco}deg) scale(${s})`;
    },
  );
  const marca = useTransform(
    t,
    [0, 1050, ABERTURA.soltar + 60, ABERTURA.soltar + 780],
    [0, 1, 1, 0],
  );
  const escalaMarca = useTransform(t, [0, ABERTURA.foco], [0.94, 1]);
  const foco = useTransform(t, [0, ABERTURA.foco], ["blur(7px)", "blur(0px)"]);
  const ponto = useTransform(
    t,
    [0, 900, ABERTURA.soltar + 60, ABERTURA.soltar + 440],
    [0, 1, 1, 0],
  );
  const corpo = useTransform(
    t,
    [ABERTURA.soltar, ABERTURA.soltar + 260],
    [0, 1],
  );
  // A luz sai do centro do ponto e alcança as duas lentes da capa.
  const raio = useTransform(
    t,
    [ABERTURA.soltar - 120, ABERTURA.chegar + 200],
    [0.11, 4.1],
  );
  const halo = useTransform(
    t,
    [ABERTURA.soltar - 140, ABERTURA.soltar + 90, ABERTURA.chegar + 200],
    [0, 0.62, 0],
  );

  useEffect(() => {
    onFaseChange(visivel ? "convite" : "formando");
  }, [visivel, onFaseChange]);
  return (
    <section
      className={styles.raiz}
      data-fase={visivel ? "convite" : "formando"}
      aria-label="Abertura da retrospectiva"
    >
      {!imediato && (
        <div className={styles.centroMarca}>
          {!visivel && (
            <motion.div
              className={styles.impressao}
              style={{ opacity: marca, filter: foco, scale: escalaMarca }}
            >
              <span
                className={styles.marca}
                role="img"
                aria-label="Realiza.vc"
              />
              <span className={styles.legendaMarca}>
                {papel === "mentor"
                  ? "Sua retrospectiva como mentor"
                  : "Sua retrospectiva de mentoria"}
              </span>
            </motion.div>
          )}
          <div className={styles.origem} ref={origem} aria-hidden>
            <motion.span
              className={styles.halo}
              style={{ opacity: halo, scale: raio }}
            />
            <span className={styles.centroPonto}>
              <motion.span
                className={styles.voo}
                style={{ transform: trajeto }}
              >
                <motion.span className={styles.blob} style={{ opacity: corpo }}>
                  {batida > 0 && (
                    <LizaBlob
                      responsivo
                      tamanho={TAMANHO_LIZA_BASE}
                      className="size-full min-w-0 min-h-0"
                      estado={falando ? "falando" : "aberto"}
                      estatico={parado}
                      seguirCursor={false}
                    />
                  )}
                </motion.span>
                <motion.span
                  className={styles.ponto}
                  style={{ opacity: ponto }}
                />
              </motion.span>
            </span>
          </div>
        </div>
      )}
      <div className={styles.convite} inert={!visivel} aria-hidden={!visivel}>
        <div className={styles.chegada}>
          <div className={styles.pouso} ref={pouso} aria-hidden>
            {imediato && (
              <LizaBlob
                responsivo
                tamanho={TAMANHO_LIZA_BASE}
                className="size-full min-w-0 min-h-0"
                // "aberto" faz o aceno de chegada (1,2 s); quem volta à
                // abertura já foi recebido e não deve ver a entrada de novo.
                estado={revisita ? "parado" : "aberto"}
                estatico={parado}
                seguirCursor={false}
              />
            )}
          </div>
          {saudacao && (
            <motion.p
              className={styles.balao}
              initial={imediato ? false : { opacity: 0, scale: 0.55, y: 6 }}
              animate={
                visivel
                  ? { opacity: 1, scale: 1, y: 0 }
                  : { opacity: 0, scale: 0.55, y: 6 }
              }
              // O balão abre quando a Liza termina o voo até o pouso.
              transition={
                imediato
                  ? { duration: 0 }
                  : {
                      delay: (ABERTURA.chegar - ABERTURA.revelar) / 1000,
                      type: "spring",
                      stiffness: 420,
                      damping: 22,
                    }
              }
            >
              {saudacao}
            </motion.p>
          )}
        </div>
        <div className={styles.palavras} data-frase={frase || undefined}>
          <p className={styles.edicao}>
            {papel === "mentor"
              ? "Retrospectiva da prática"
              : "Retrospectiva da mentoria"}
          </p>
          <h1 className={styles.pergunta}>
            <LinhaRevelada visivel={frase} atraso={0.06} parado={imediato}>
              {linhas
                ? linhas[0]
                : papel === "mentor"
                  ? comecando
                    ? "O começo da sua"
                    : "Guardei o retrato da sua"
                  : comecando
                    ? nome
                      ? `${nome}, lembra do seu`
                      : "Lembra do seu"
                    : nome
                      ? `${nome}, guardei algumas`
                      : "Guardei algumas"}
            </LinhaRevelada>
            <em>
              <LinhaRevelada visivel={frase} atraso={0.24} parado={imediato}>
                {linhas
                  ? linhas[1]
                  : papel === "mentor"
                    ? comecando
                      ? "prática como mentor."
                      : "prática como mentor."
                    : comecando
                      ? "primeiro encontro?"
                      : "lembranças pra você."}
              </LinhaRevelada>
            </em>
          </h1>
        </div>
      </div>
      <p className={styles.acao}>
        <ArrowUp size={17} aria-hidden />
        <span className={styles.acaoDesktop}>Role pra continuar</span>
        <span className={styles.acaoToque}>
          Toque à direita ou deslize pra cima
        </span>
      </p>
    </section>
  );
}
