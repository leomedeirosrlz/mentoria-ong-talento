"use client";

import { useEffect } from "react";
import { motion } from "motion/react";
import { ArrowUp } from "@phosphor-icons/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { Button } from "@/components/ui/button";
import { CURVA_LEITURA, LinhaRevelada, PalavraEmComum } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./intro-abertura.module.css";

const SEGURAR_MARCA = [1950] as const;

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
  const [batida, revelar] = useBatida(SEGURAR_MARCA, parado || revisita);
  const visivel = batida > 0;
  useEffect(() => {
    onFaseChange(visivel ? "convite" : "formando");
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
          revelar();
        }
      }}
    >
      <div className={styles.composicao}>
        {!visivel && <div className={styles.placa}>{marca(false)}</div>}
        <div aria-hidden={!visivel} inert={!visivel}>
          <div className={styles.lugarMarca}>{visivel && <><span aria-hidden="true"><LizaBlob estado="aberto" tamanho={33} seguirCursor={!parado} estatico={parado} /></span>{marca(true)}</>}</div>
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
