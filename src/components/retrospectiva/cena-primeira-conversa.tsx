"use client";

import { motion } from "motion/react";
import { useMemo } from "react";
import styles from "./narrativa.module.css";
import { LegendaMovel, LinhaRevelada, PalavraEmComum } from "./texto-em-cena";
import { CirculoCaneta } from "./circulo-caneta";
import type { DadosStories } from "@/lib/retrospectiva-stories";
import { useBatida } from "./use-batida";

const DIA = 86_400_000;
const formato = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  timeZone: "UTC",
});
const formatoAno = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const PAUSAS = [2300, 1800, 1200] as const;
const SEM_TURMA = [1450] as const;

function diaCivil(iso?: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.slice(0, 10))) return null;
  const dia = new Date(iso.slice(0, 10) + "T12:00:00Z");
  return Number.isFinite(dia.getTime()) ? dia : null;
}

function Folhinha({
  inicio, fim, virar, chegou, parado, encontro,
}: {
  inicio: Date | null;
  fim: Date | null;
  virar: boolean;
  chegou: boolean;
  parado: boolean;
  encontro: DadosStories["encontros"][number];
}) {
  const dias = useMemo(() => {
    if (!fim) return [];
    if (!inicio || inicio >= fim || parado) return [fim];
    const total = Math.round((fim.getTime() - inicio.getTime()) / DIA);
    const passos = Math.min(8, total);
    return Array.from({ length: passos + 1 }, (_, i) =>
      new Date(inicio.getTime() + Math.round((i * total) / passos) * DIA));
  }, [inicio, fim, parado]);
  const formatoMes = inicio && fim && inicio.getUTCFullYear() !== fim.getUTCFullYear() ? formatoAno : formato;
  const rotulo = (dia: Date) => `${dia.getUTCDate()} de ${formatoMes.format(dia)}`;
  const atual = virar ? fim : (dias[0] ?? fim);
  if (!dias.length) return <p className={styles.dataAusente}>{encontro.dataCurta || `Encontro nº ${encontro.numero}`}</p>;
  return (
    <div className={styles.folhinha}>
      <time className="sr-only" dateTime={atual?.toISOString().slice(0, 10)}>{atual && rotulo(atual)}</time>
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{ y: virar ? `-${100 * (dias.length - 1) / dias.length}%` : "0%" }}
        transition={{ duration: parado ? 0 : 1.45, ease: [0.48, 0, 0.18, 1] }}
      >
        {dias.map(dia => (
          <div className={styles.folhaData} key={dia.getTime()}>
            <span className={styles.dia}>{dia.getUTCDate()}
              {chegou && dia === dias.at(-1) && <CirculoCaneta visivel cor="var(--retro-tinta)"
                duracao={parado ? 0 : 0.85} espessura={2}
                className="pointer-events-none absolute -inset-x-[12%] -inset-y-[6%] h-[116%] w-[124%] -rotate-6" />}
            </span>
            <span className={styles.mes}>de {formatoMes.format(dia)}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export function CenaPrimeiraConversa({ dados, parado }: { dados: DadosStories; parado: boolean }) {
  const primeiro = dados.encontros[0];
  const inicio = useMemo(
    () => diaCivil(dados.inicioTurma),
    [dados.inicioTurma],
  );
  const fim = useMemo(() => diaCivil(primeiro?.dataIso), [primeiro?.dataIso]);
  const calendario = Boolean(inicio && fim && inicio < fim);
  const [batida] = useBatida(calendario ? PAUSAS : SEM_TURMA, parado);
  if (!primeiro) return null;
  const saiu = !calendario || batida > 0;
  const chegou = !calendario || batida > 1;
  const tema = batida === (calendario ? PAUSAS.length : SEM_TURMA.length);
  const titulo = !saiu
    ? "Foi aqui que a turma começou."
    : chegou
      ? "A primeira conversa de vocês."
      : "Até que vocês se encontraram.";
  return (
    <section
      className="relative grid h-full place-items-center px-7 text-center"
      aria-label="A primeira conversa"
    >
      <div className="flex w-full max-w-xl flex-col items-center">
        <p className="mb-[clamp(1.3rem,4dvh,3rem)] text-[clamp(1rem,3.8vw,1.6rem)]">
          <LegendaMovel texto={titulo} parado={parado}>
            {chegou ? (
              <>
                A primeira{" "}
                <PalavraEmComum
                  grupo="encontro"
                  palavra="conversa"
                  parado={parado}
                />{" "}
                de vocês.
              </>
            ) : (
              titulo
            )}
          </LegendaMovel>
        </p>
        <Folhinha inicio={inicio} fim={fim} virar={saiu} chegou={chegou} parado={parado} encontro={primeiro} />
        <div className="mt-[clamp(1.6rem,5dvh,3.2rem)] min-h-[4.7rem] max-w-sm">
          {primeiro?.tema && (
            <h2
              aria-hidden={!tema}
              className="text-[clamp(1.1rem,4vw,1.7rem)] leading-tight font-medium text-balance"
            >
              <LinhaRevelada visivel={tema} parado={parado}>
                {primeiro.tema}
              </LinhaRevelada>
            </h2>
          )}
        </div>
      </div>
    </section>
  );
}
