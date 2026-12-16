"use client";

import { useMemo } from "react";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { fraseDoApelido } from "@/lib/retrospectiva-conversas";
import { ApelidoDaDupla } from "./cenas-conversas";
import { ExplorarAssuntos, type EncontroExplorar } from "./explorar-assuntos";
import styles from "./narrativa.module.css";
import { useBatida } from "./use-batida";

const DIA_MES = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

// Com duas duplas na história a numeração recomeça; dia e mês identificam o encontro.
function rotuloDoEncontro(data: string | null, numero: number) {
  if (data) {
    const d = new Date(`${data.slice(0, 10)}T12:00:00Z`);
    if (Number.isFinite(d.getTime())) return DIA_MES.format(d);
  }
  return `Encontro ${numero}`;
}

export function CenaAssuntosAgregada({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "assuntos" }>;
  parado: boolean;
}) {
  const encontros = useMemo<EncontroExplorar[]>(
    () =>
      tela.encontros.map((e) => ({
        chave: e.chave,
        rotulo: rotuloDoEncontro(e.data, e.numero),
        tema: e.tema?.trim() || null,
        data: e.data,
      })),
    [tela.encontros],
  );
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.centro}>
      <ExplorarAssuntos
        assuntos={tela.lista}
        encontros={encontros}
        parado={parado}
        // O mentor junta várias duplas: os assuntos são das mentorias dele.
        chamada={tela.papel === "mentor" ? "Os assuntos das suas mentorias" : undefined}
      />
    </section>
  );
}

export function CenaPersonaAgregada({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "persona" }>;
  parado: boolean;
}) {
  const fase = useBatida(FRASE, parado);
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.centro}>
      <ApelidoDaDupla persona={{ ...tela.persona, frase: fraseDoApelido(tela.persona, tela.papel) }} fraseVisivel={fase >= 1} parado={parado} />
    </section>
  );
}

const FRASE = [1100] as const;
