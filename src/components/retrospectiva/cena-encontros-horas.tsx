"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { ContadorFlip } from "./contador-flip";
import type { RetroDemoDados } from "./fixtures-demo";
import { useBatida } from "./use-batida";
import styles from "./narrativa.module.css";

const ASSENTAR = [2450] as const;
const MARCOS = [
  { horas: 4, texto: "Já cabe uma tarde inteira.", cor: "#ffd5b8" },
  { horas: 12, texto: "Meio dia de conversa.", cor: "#ffc19e" },
  { horas: 24, texto: "Um dia inteirinho, em dupla.", cor: "#f7dd83" },
  { horas: 48, texto: "Dois dias só de conversa.", cor: "#eadf95" },
];

export function CenaEncontrosHoras({
  dados,
  onRipple,
  parado,
}: {
  dados: RetroDemoDados;
  onRipple: (x: number, y: number, forca?: number) => void;
  parado: boolean;
}) {
  const total = dados.horasEmDupla;
  const marcos = useMemo(
    () =>
      MARCOS.filter((m) => m.horas < total)
        .slice(-3)
        .map((m) => m.horas),
    [total],
  );
  const [fase, revelar] = useBatida(ASSENTAR, parado);
  const [atingido, setAtingido] = useState(0);
  const final = parado || atingido === total;
  const marco = MARCOS.find((m) => m.horas === atingido);
  const cor = final ? "#e4f5ac" : (marco?.cor ?? "#ffddcb");
  return (
    <section
      aria-label="Encontros e horas em dupla"
      className={styles.centro}
      style={{ "--cor-placa": cor } as CSSProperties}
    >
      {fase === 0 ? (
        <Button
          variant={null}
          size={null}
          type="button"
          onClick={revelar}
          data-no-story-tap="true"
          className={styles.respiro}
        >
          <strong className={styles.numero}>{dados.encontrosRealizados}</strong>
          <em>encontros.</em>
        </Button>
      ) : (
        <div className={styles.coluna}>
          <p className={styles.legenda}>
            {dados.encontrosRealizados} encontros somaram
          </p>
          <ContadorFlip
            valor={total}
            casas={Math.max(2, String(total).length)}
            unidade={total === 1 ? "hora em dupla" : "horas em dupla"}
            ativo
            marcos={marcos}
            duracaoMs={1350}
            parado={parado}
            onMarco={(n) => {
              setAtingido(n);
              onRipple(0.54, 0.7, 0.4);
            }}
            onConcluir={() => {
              setAtingido(total);
              onRipple(0.54, 0.7, 0.55);
            }}
          />
          <p
            key={atingido}
            aria-live="polite"
            className={styles.marco}
            style={{ color: cor }}
          >
            {final
              ? "Esse tempo foi de vocês."
              : (marco?.texto ?? "Hora por hora…")}
          </p>
        </div>
      )}
    </section>
  );
}
