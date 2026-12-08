"use client";

import { useContext, useEffect, useLayoutEffect, useRef } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import { ArrowUp } from "@phosphor-icons/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { ABERTURA, suave } from "@/lib/retrospectiva-shader/formacao";
import { LinhaRevelada, PalavraEmComum } from "./texto-em-cena";
import { TempoDaCena, useBatida } from "./use-batida";
import styles from "./intro-abertura.module.css";

const BATIDAS = [ABERTURA.foco, ABERTURA.revelar - ABERTURA.foco] as const;
export type FaseAbertura = "formando" | "convite";
const TAMANHO_LIZA = 56;

export function IntroAbertura({
  nome,
  comecando,
  mesInicio,
  revisita,
  parado,
  onFaseChange,
}: {
  nome: string;
  comecando: boolean;
  mesInicio?: string;
  revisita: boolean;
  parado: boolean;
  onFaseChange: (fase: FaseAbertura) => void;
}) {
  const imediato = parado || revisita;
  const batida = useBatida(BATIDAS, imediato);
  const visivel = batida === BATIDAS.length;
  const fim = useMotionValue<number>(ABERTURA.fim);
  const tempo = useContext(TempoDaCena);
  const t = imediato || !tempo ? fim : tempo;
  const origem = useRef<HTMLDivElement>(null);
  const pouso = useRef<HTMLDivElement>(null);
  const dx = useMotionValue(0),
    dy = useMotionValue(0),
    escalaPonto = useMotionValue(0.14);
  useLayoutEffect(() => {
    const de = origem.current,
      para = pouso.current;
    if (!de || !para) return;
    function medir() {
      const a = de!.getBoundingClientRect(),
        b = para!.getBoundingClientRect();
      dx.set(b.left + b.width / 2 - (a.left + a.width / 2));
      dy.set(b.top + b.height / 2 - (a.top + a.height / 2));
      escalaPonto.set(a.width / TAMANHO_LIZA);
    }
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(medir);
    obs.observe(de);
    obs.observe(para);
    if (para.parentElement) obs.observe(para.parentElement);
    return () => obs.disconnect();
  }, [dx, dy, escalaPonto]);
  const viagem = useTransform(() =>
    suave((t.get() - ABERTURA.soltar) / (ABERTURA.chegar - ABERTURA.soltar)),
  );
  const trajeto = useTransform(() => {
    const p = viagem.get(),
      arco = Math.sin(Math.PI * p);
    const s = escalaPonto.get() + (1 - escalaPonto.get()) * p;
    return `translate3d(${dx.get() * p + arco * 15}px,${dy.get() * p - arco * 47}px,0) rotate(${-14 * arco}deg) scale(${s})`;
  });
  const marca = useTransform(
    t,
    [0, 620, ABERTURA.soltar + 60, ABERTURA.soltar + 720],
    [0.05, 1, 1, 0],
  );
  const foco = useTransform(t, [0, ABERTURA.foco], ["blur(12px)", "blur(0px)"]);
  const ponto = useTransform(
    t,
    [0, 540, ABERTURA.soltar + 80, ABERTURA.soltar + 620],
    [0, 1, 1, 0],
  );
  const corpo = useTransform(t, [ABERTURA.soltar, ABERTURA.soltar + 250], [0, 1]);
  // A luz sai do centro do ponto e alcança as duas lentes da capa.
  const raio = useTransform(t, [ABERTURA.soltar - 150, ABERTURA.chegar + 250], [0.11, 4.1]);
  const halo = useTransform(
    t,
    [ABERTURA.soltar - 180, ABERTURA.soltar + 120, ABERTURA.chegar + 250],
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
      <div className={styles.centroMarca}>
        {!visivel && (
          <motion.div className={styles.impressao} style={{ opacity: marca, filter: foco }}>
            <span className={styles.marca} role="img" aria-label="Realiza.vc" />
            <span className={styles.legendaMarca}>A sua retrospectiva de mentoria</span>
          </motion.div>
        )}
        <div className={styles.origem} ref={origem} aria-hidden>
          {!imediato && (
            <motion.span className={styles.halo} style={{ opacity: halo, scale: raio }} />
          )}
          <span className={styles.centroPonto}>
            <motion.span className={styles.voo} style={{ transform: trajeto }}>
              <motion.span className={styles.blob} style={{ opacity: corpo }}>
                {batida > 0 && (
                  <LizaBlob
                    tamanho={TAMANHO_LIZA}
                    estado="aberto"
                    estatico={parado}
                    seguirCursor={false}
                  />
                )}
              </motion.span>
              <motion.span className={styles.ponto} style={{ opacity: ponto }} />
            </motion.span>
          </span>
        </div>
      </div>
      <div className={styles.convite} inert={!visivel} aria-hidden={!visivel}>
        <div className={styles.pouso} ref={pouso} aria-hidden />
        <div className={styles.palavras}>
          <p className={styles.edicao}>Retrospectiva da mentoria</p>
          <h1 className={styles.pergunta}>
            <LinhaRevelada visivel={visivel} atraso={0.06} parado={imediato}>
              {comecando ? `${nome}, bora guardar` : `${nome}, lembra`}
            </LinhaRevelada>
            <em>
              <LinhaRevelada visivel={visivel} atraso={0.24} parado={imediato}>
                {comecando ? (
                  "seu primeiro encontro?"
                ) : mesInicio ? (
                  <>
                    de <PalavraEmComum grupo="mês" palavra={mesInicio} parado={parado} />?
                  </>
                ) : (
                  "do começo?"
                )}
              </LinhaRevelada>
            </em>
          </h1>
          <p className={styles.acao}>
            <ArrowUp size={17} aria-hidden /> Deslize para cima para começar
          </p>
        </div>
      </div>
    </section>
  );
}
