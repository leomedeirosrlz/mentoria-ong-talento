"use client";

import { motion } from "motion/react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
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
  atual,
  fim,
  virar,
}: {
  atual: Date;
  fim: Date;
  virar: boolean;
}) {
  const dias = useMemo(() => {
    const total = Math.round((fim.getTime() - atual.getTime()) / DIA);
    const passos = Math.min(8, Math.max(0, total));
    return Array.from({ length: passos + 1 }, (_, i) =>
      new Date(
        atual.getTime() + Math.round((i * total) / (passos || 1)) * DIA,
      ).getUTCDate(),
    );
  }, [atual, fim]);
  return (
    <span aria-hidden className="block h-[1.07em] overflow-hidden">
      <motion.span
        className="flex flex-col"
        initial={false}
        animate={{ y: virar ? `-${(dias.length - 1) * 1.07}em` : 0 }}
        transition={{ duration: 1.45, ease: [0.48, 0, 0.18, 1] }}
      >
        {dias.map((n, i) => (
          <span key={i} className="block h-[1.07em] leading-[1.07]">
            {String(n).padStart(2, "0")}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export function CenaPrimeiraConversa({
  dados,
  onAvancar,
  onRipple,
  parado,
}: {
  dados: DadosStories;
  onAvancar: () => void;
  onRipple: (x: number, y: number, forca?: number) => void;
  parado: boolean;
}) {
  const primeiro = dados.encontros[0];
  const inicio = useMemo(
    () => diaCivil(dados.inicioTurma),
    [dados.inicioTurma],
  );
  const fim = useMemo(() => diaCivil(primeiro?.dataIso), [primeiro?.dataIso]);
  const calendario = Boolean(inicio && fim && inicio < fim);
  const [batida, revelar] = useBatida(calendario ? PAUSAS : SEM_TURMA, parado);
  if (!primeiro) return null;
  const saiu = !calendario || batida > 0;
  const chegou = !calendario || batida > 1;
  const tema = batida === (calendario ? PAUSAS.length : SEM_TURMA.length);
  const data = saiu ? fim : inicio;
  const mes =
    inicio && fim && inicio.getUTCFullYear() !== fim.getUTCFullYear()
      ? formatoAno
      : formato;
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
        <Button
          variant={null}
          size={null}
          type="button"
          data-no-story-tap="true"
          aria-label={
            tema ? "Continuar a retrospectiva" : "Revelar a primeira conversa"
          }
          onClick={() => {
            if (tema) onAvancar();
            else {
              revelar();
              onRipple(0.5, 0.52);
            }
          }}
          className="relative flex flex-col items-center text-current"
        >
          <span className="relative inline-block px-6 text-[clamp(6rem,min(29vw,19dvh),12rem)] leading-none font-semibold tracking-[-.075em] tabular-nums">
            {inicio && fim && calendario && !parado && batida < 2 ? (
              <Folhinha atual={inicio} fim={fim} virar={saiu} />
            ) : (
              <span aria-hidden className="block leading-[1.07]">
                {data
                  ? String(data.getUTCDate()).padStart(2, "0")
                  : primeiro.dataCurta.split(" de ")[0] || `nº ${primeiro.numero}`}
              </span>
            )}
            <CirculoCaneta
              visivel={chegou}
              cor="var(--retro-tinta)"
              duracao={parado ? 0 : 0.95}
              espessura={2}
              className="pointer-events-none absolute -inset-x-[9%] -inset-y-[5%] h-[116%] w-[118%] -rotate-6"
            />
          </span>
          <span className="mt-3 block text-[clamp(2.3rem,8vw,4.7rem)] leading-none tracking-[-.06em] italic [font-family:Georgia,serif]">
            <PalavraEmComum
              grupo="mês"
              palavra={
                (data
                  ? mes.format(data)
                  : primeiro?.dataCurta?.split(" de ")[1]) ?? "encontro"
              }
              parado={parado}
            />
          </span>
        </Button>
        <p className="sr-only" aria-live="polite">
          {!saiu && inicio
            ? `Início da turma, ${inicio.getUTCDate()} de ${mes.format(inicio)}`
            : primeiro?.dataCurta || `Encontro número ${primeiro.numero}`}
        </p>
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
