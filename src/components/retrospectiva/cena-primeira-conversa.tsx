"use client";

import { motion, useTransform } from "motion/react";
import { useContext, useMemo, useState } from "react";
import styles from "./narrativa.module.css";
import { LegendaMovel, LinhaRevelada, PalavraEmComum } from "./texto-em-cena";
import { CirculoCaneta } from "./circulo-caneta";
import type { DadosStories } from "@/lib/retrospectiva-stories";
import { TempoDaCena, useBatida } from "./use-batida";
import { suave } from "@/lib/retrospectiva-shader/formacao";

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
const VIRADA_MS = 1450;
const SEM_TURMA = [1450] as const;

function diaCivil(iso?: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.slice(0, 10))) return null;
  const dia = new Date(iso.slice(0, 10) + "T12:00:00Z");
  return Number.isFinite(dia.getTime()) ? dia : null;
}

function Folhinha({
  inicio, fim, chegou, parado, ausente,
}: {
  inicio: Date | null;
  fim: Date | null;
  chegou: boolean;
  parado: boolean;
  ausente: string;
}) {
  const dias = useMemo(() => {
    if (!fim) return [];
    if (!inicio || inicio.getTime() === fim.getTime() || parado) return [fim];
    // A primeira conversa pode vir antes da turma: a folhinha volta os dias.
    const total = Math.round((fim.getTime() - inicio.getTime()) / DIA);
    const passos = Math.min(8, Math.abs(total));
    return Array.from({ length: passos + 1 }, (_, i) =>
      new Date(inicio.getTime() + Math.round((i * total) / passos) * DIA));
  }, [inicio, fim, parado]);
  const formatoMes = inicio && fim && inicio.getUTCFullYear() !== fim.getUTCFullYear() ? formatoAno : formato;
  const rotulo = (dia: Date) => `${dia.getUTCDate()} de ${formatoMes.format(dia)}`;
  const tempo = useContext(TempoDaCena);
  // No player agregado o relógio já corre durante a pergunta: a rolagem conta
  // a partir da montagem da cena.
  const [montadoEm] = useState(() => tempo?.get() ?? 0);
  const posicao = useTransform(() => {
    if (parado || !tempo || dias.length < 2) return 0;
    return suave((tempo.get() - montadoEm - PAUSAS[0]) / VIRADA_MS) * (dias.length - 1);
  });
  const y = useTransform(posicao, (i) => `${-100 * i / Math.max(1, dias.length)}%`);
  const meses = useMemo(() => dias.map(dia => formatoMes.format(dia)), [dias, formatoMes]);
  const mesVisivel = useTransform(posicao, (i) => meses[Math.round(i)] ?? "");
  const atual = chegou ? fim : (dias[0] ?? fim);
  if (!dias.length) return <p className={styles.dataAusente}>{ausente}</p>;
  return (
    <div className={styles.folhinha}>
      <time className="sr-only" dateTime={atual?.toISOString().slice(0, 10)}>{atual && rotulo(atual)}</time>
      <div className={styles.janelaDia} aria-hidden>
        <motion.div style={{ y }}>
          {dias.map(dia => (
            <div className={styles.folhaData} key={dia.getTime()}>
              <span className={styles.dia}>{dia.getUTCDate()}</span>
            </div>
          ))}
        </motion.div>
      </div>
      {/* O círculo fica fora da janela que recorta a rolagem: com dois dígitos
          ele passa da largura do número e seria cortado lá dentro. O número
          daqui é só molde (transparente) e não pode ter o halo de papel do
          palco: a sombra dele cobriria o dia de verdade e o deixaria branco. */}
      {chegou && fim && (
        <div className={styles.marcaDia} aria-hidden>
          <span className={`${styles.dia} text-transparent [text-shadow:none]`}>
            {fim.getUTCDate()}
            <CirculoCaneta visivel parado={parado} cor="var(--retro-tinta)"
              duracao={parado ? 0 : 0.85} espessura={2}
              className="pointer-events-none absolute -inset-x-[12%] -inset-y-[6%] h-[116%] w-[124%] -rotate-6" />
          </span>
        </div>
      )}
      <span className={styles.mes} aria-hidden>de {meses[0] === meses.at(-1) ? meses[0] : <motion.span>{mesVisivel}</motion.span>}</span>
      {/* Sem movimento a folhinha não rola do começo da turma até o dia: a
          data da turma vira uma linha parada, para a história não perdê-la. */}
      {parado && inicio && fim && inicio.getTime() !== fim.getTime() && (
        <p className="mt-3 text-[clamp(1.05rem,3.8vw,1.25rem)] font-medium">
          A turma começou em {rotulo(inicio)}.
        </p>
      )}
    </div>
  );
}

export type PrimeiroEncontro = {
  dataIso?: string | null;
  tema?: string | null;
  /** Rótulo de reserva quando a data não é conhecida. */
  ausente?: string;
};

/** Percurso do primeiro dia: início da turma, rolagem até o dia, círculo e tema.
 *  O `rodape` entra depois do tema, na mesma batida. */
export function CenaPrimeiroDia({
  inicioTurma, primeiro, sessao = false, rodape = null, className, parado,
}: {
  inicioTurma?: string | null;
  primeiro: PrimeiroEncontro;
  sessao?: boolean;
  rodape?: string | null;
  className?: string;
  parado: boolean;
}) {
  const inicio = useMemo(() => diaCivil(inicioTurma), [inicioTurma]);
  const fim = useMemo(() => diaCivil(primeiro.dataIso), [primeiro.dataIso]);
  // No mesmo dia da turma a folhinha não rola, mas a história é a mesma:
  // a turma começou, e a primeira conversa foi nesse dia. Quando a dupla
  // conversou antes da turma abrir, a folhinha volta até o dia.
  // Mais de um mês antes da turma, a dupla veio de outra edição: a data da
  // turma não conta a história dela.
  const calendario = Boolean(
    inicio && fim && inicio.getTime() - fim.getTime() <= 30 * DIA,
  );
  const batida = useBatida(calendario ? PAUSAS : SEM_TURMA, parado);
  const saiu = !calendario || batida > 0;
  const chegou = !calendario || batida > 1;
  const tema = batida === (calendario ? PAUSAS.length : SEM_TURMA.length);
  const palavra = sessao ? "sessão" : "conversa";
  const titulo = !saiu
    ? "Sua turma começou em"
    : chegou
      ? sessao
        ? "A primeira sessão foi em"
        : "A primeira conversa de vocês foi em"
      : sessao
        ? "E a primeira sessão?"
        : "E o primeiro encontro?";
  return (
    <section
      className={className ?? "relative grid h-full place-items-center px-7 text-center"}
      aria-label={sessao ? "A primeira sessão" : "A primeira conversa"}
    >
      <div className="flex w-full max-w-xl flex-col items-center text-center">
        <p className="mb-[clamp(1.3rem,4dvh,3rem)] text-[clamp(1.06rem,3.9vw,1.6rem)] font-medium">
          <LegendaMovel texto={titulo} parado={parado}>
            {chegou ? (
              <>
                A primeira{" "}
                <PalavraEmComum
                  grupo="encontro"
                  palavra={palavra}
                  parado={parado}
                />
                {sessao ? " foi em" : " de vocês foi em"}
              </>
            ) : (
              titulo
            )}
          </LegendaMovel>
        </p>
        <Folhinha
          inicio={calendario ? inicio : null} fim={fim} chegou={chegou} parado={parado}
          ausente={primeiro.ausente ?? ""}
        />
        <div className={`mt-[clamp(1.6rem,5dvh,3.2rem)] max-w-sm sm:max-w-md ${rodape ? "min-h-[3.3rem]" : "min-h-[4.7rem]"}`}>
          {primeiro.tema && (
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
        {rodape && (
          <p
            aria-hidden={!tema}
            className="mt-3 max-w-xs sm:max-w-md text-[clamp(1.06rem,3.9vw,1.38rem)] font-medium leading-snug text-balance"
          >
            <LinhaRevelada atraso={0.45} visivel={tema} parado={parado}>
              {rodape}
            </LinhaRevelada>
          </p>
        )}
      </div>
    </section>
  );
}

export function CenaPrimeiraConversa({ dados, parado }: { dados: DadosStories; parado: boolean }) {
  const primeiro = dados.encontros[0];
  if (!primeiro) return null;
  return (
    <CenaPrimeiroDia
      inicioTurma={dados.inicioTurma}
      primeiro={{
        dataIso: primeiro.dataIso,
        tema: primeiro.tema,
        ausente: primeiro.dataCurta || `Encontro nº ${primeiro.numero}`,
      }}
      parado={parado}
    />
  );
}
