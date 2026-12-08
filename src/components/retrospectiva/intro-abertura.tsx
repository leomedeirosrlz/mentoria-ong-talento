"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowUp } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { CURVA_LEITURA, LinhaRevelada, PalavraEmComum } from "./texto-em-cena";
import styles from "./intro-abertura.module.css";

export type FaseAbertura = "formando" | "convite";

export function IntroAbertura({
  nome,
  comecando,
  mesInicio,
  revisita,
  parado,
  onFaseChange,
  onComecar,
  onRipple,
}: {
  nome: string;
  comecando: boolean;
  mesInicio?: string;
  revisita: boolean;
  parado: boolean;
  onFaseChange: (fase: FaseAbertura) => void;
  onComecar: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}) {
  const [convite, setConvite] = useState(revisita);
  const visivel = parado || convite;
  useEffect(() => {
    onFaseChange(visivel ? "convite" : "formando");
    if (visivel) return;
    const timer = window.setTimeout(() => setConvite(true), 1950);
    return () => window.clearTimeout(timer);
  }, [visivel, onFaseChange]);

  const marca = (pequena: boolean) => (
    <motion.span
      role="img"
      aria-label="Realiza.vc"
      className={pequena ? styles.assinatura : styles.marca}
      layoutId={parado ? undefined : "marca-retrospectiva"}
      transition={{ layout: { duration: 0.82, ease: CURVA_LEITURA } }}
    />
  );
  return (
    <section
      aria-label="Abertura da retrospectiva"
      className={styles.raiz}
      data-fase={visivel ? "convite" : "formando"}
      onClick={(e) => {
        if (!visivel) {
          e.stopPropagation();
          setConvite(true);
        }
      }}
    >
      <div className={styles.composicao}>
        {!visivel && <div className={styles.placa}>{marca(false)}</div>}
        <div aria-hidden={!visivel} inert={!visivel}>
          <div className={styles.lugarMarca}>{visivel && marca(true)}</div>
          <h1 className={styles.pergunta}>
            <span className="sr-only">Sua retrospectiva. </span>
            <LinhaRevelada visivel={visivel} atraso={0.12} parado={parado}>
              {comecando ? `${nome}, bora guardar` : `${nome}, lembra`}
            </LinhaRevelada>
            <em>
              <LinhaRevelada visivel={visivel} atraso={0.34} parado={parado}>
                {comecando ? (
                  "seu primeiro encontro?"
                ) : mesInicio ? (
                  <>
                    de{" "}
                    <PalavraEmComum
                      grupo="mês"
                      palavra={mesInicio}
                      parado={parado}
                    />
                    ?
                  </>
                ) : (
                  "do começo?"
                )}
              </LinhaRevelada>
            </em>
          </h1>
          <Button
            variant={null}
            size={null}
            type="button"
            data-no-story-tap="true"
            aria-label="Começar a retrospectiva"
            className={styles.acao}
            onClick={(e) => {
              e.stopPropagation();
              onRipple(0.5, 0.68, 0.6);
              onComecar();
            }}
          >
            <ArrowUp size={17} aria-hidden /> Toque ou deslize para começar
          </Button>
        </div>
      </div>
    </section>
  );
}
