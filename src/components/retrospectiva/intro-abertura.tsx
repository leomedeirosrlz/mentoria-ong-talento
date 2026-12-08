"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import styles from "./intro-abertura.module.css";

export type FaseAbertura = "formando" | "convite";

export function IntroAbertura({ nome, comecando, mesInicio, parado, onFaseChange, onComecar, onRipple }: {
  nome: string;
  comecando: boolean;
  mesInicio?: string;
  parado: boolean;
  onFaseChange: (fase: FaseAbertura) => void;
  onComecar: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
}) {
  const [convite, setConvite] = useState(false);
  const visivel = parado || convite;
  useEffect(() => {
    onFaseChange(visivel ? "convite" : "formando");
    if (visivel) return;
    const timer = window.setTimeout(() => setConvite(true), 2150);
    return () => window.clearTimeout(timer);
  }, [visivel, onFaseChange]);
  return (
    <section aria-label="Abertura da retrospectiva" className={styles.raiz}
      data-fase={visivel ? "convite" : "formando"}
      onClick={(e) => {
        if (!visivel) { e.stopPropagation(); setConvite(true); }
      }}>
      <div className={styles.composicao}>
        <span className={styles.marca} role="img" aria-label="Realiza.vc" />
        <div aria-hidden={!visivel} inert={!visivel} className={styles.convite}>
          <p className={styles.assinatura}>Sua retrospectiva</p>
          <h1 className={styles.pergunta}>
            {comecando ? <>{nome}, bora guardar <em>seu primeiro encontro?</em></> :
              <>{nome}, lembra <em>{mesInicio ? `de ${mesInicio}?` : "do começo?"}</em></>}
          </h1>
          <Button variant={null} size={null} type="button" data-no-story-tap="true"
            aria-label="Começar a retrospectiva" className={styles.acao} onClick={(e) => {
              e.stopPropagation();
              onRipple(0.5, 0.68, 0.6);
              onComecar();
            }}>
            <ArrowUp size={17} aria-hidden /> Toque ou deslize para começar
          </Button>
        </div>
      </div>
    </section>
  );
}
