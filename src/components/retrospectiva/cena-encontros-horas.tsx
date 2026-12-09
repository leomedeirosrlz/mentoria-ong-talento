"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import {
  CURVA_LEITURA,
  LegendaMovel,
  LinhaRevelada,
  TrocaDeBatida,
} from "./texto-em-cena";
import { MARCA } from "./arte-edicao";
import { ContadorFlip } from "./contador-flip";
import { medidaDeTempo, type DadosStories } from "@/lib/retrospectiva-stories";
import { useBatida } from "./use-batida";
import styles from "./narrativa.module.css";

const ASSENTAR = [2850] as const;
const MARCOS = [
  { horas: 4, texto: "Já dá uma tarde inteira.", cor: "#e6edcf" },
  { horas: 12, texto: "Metade de um dia!", cor: "#b9dc79" },
  { horas: 24, texto: "Um dia inteiro de conversa.", cor: "#ffe598" },
  { horas: 48, texto: "Já são dois dias de conversa.", cor: "#d4eb88" },
];

export function marcosDoTempo(total: number) {
  return MARCOS.filter((m) => m.horas < total).slice(-3).map((m) => m.horas);
}

export function CenaEncontrosHoras({
  dados,
  parado,
}: {
  dados: DadosStories;
  parado: boolean;
}) {
  const tempo = medidaDeTempo(dados.minutosEmDupla);
  const total = tempo?.valor ?? 0;
  const horas = tempo?.horas ?? 0;
  const marcos = useMemo(() => marcosDoTempo(horas), [horas]);
  const fase = useBatida(ASSENTAR, parado);
  const [atingido, setAtingido] = useState(0);
  const final = parado || atingido === total;
  const marco = MARCOS.find((m) => m.horas === atingido);
  const cor = final ? MARCA.amarelo : (marco?.cor ?? MARCA.papel);
  const encontro = dados.encontrosRealizados === 1 ? "encontro" : "encontros";
  const numeroEncontros = (grande: boolean) => (
    <motion.strong
      layoutId={parado ? undefined : "total-de-encontros"}
      className={grande ? styles.numero : "inline-block"}
      transition={{ layout: { duration: 0.74, ease: CURVA_LEITURA } }}
    >
      {dados.encontrosRealizados}
    </motion.strong>
  );
  if (!tempo) return <section aria-label="Encontros realizados" className={styles.centro}><h2 className={styles.respiro}>{numeroEncontros(true)}<em>{encontro} em dupla.</em></h2></section>;
  return (
    <section
      aria-label="Encontros e horas em dupla"
      className={styles.centro}
      style={{ "--cor-placa": cor } as CSSProperties}
    >
      <TrocaDeBatida passo={fase} parado={parado}>
        {fase === 0 ? (
          <h2 className={styles.respiro}
          >
            {numeroEncontros(true)}
            <em>
              <LinhaRevelada atraso={0.35} parado={parado}>
                {encontro}.
              </LinhaRevelada>
            </em>
          </h2>
        ) : (
          <div className={styles.coluna}>
            <p className={styles.legenda}>
              {numeroEncontros(false)} {encontro}. E quanto tempo deu?
            </p>
            <ContadorFlip
              valor={total}
              casas={Math.max(2, String(total).length)}
              unidade={tempo.legenda}
              ativo
              marcos={marcos}
              duracaoMs={1350}
              parado={parado}
              onMarco={setAtingido}
              onConcluir={() => setAtingido(total)}
            />
            <p
              aria-live="polite"
              className={styles.marco}
              style={{ color: cor }}
            >
              <LegendaMovel
                texto={
                  final
                    ? "Tudo isso de conversa."
                    : (marco?.texto ?? "Vamos somar…")
                }
                parado={parado}
              />
            </p>
          </div>
        )}
      </TrocaDeBatida>
    </section>
  );
}
