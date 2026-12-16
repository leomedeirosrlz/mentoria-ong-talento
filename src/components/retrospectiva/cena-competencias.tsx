"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import {
  leituraDasCompetencias,
  movimentoDa,
  type ItemCompetencia,
  type MovimentoCompetencia,
} from "@/lib/retrospectiva-competencias";
import { cn } from "@/lib/utils";
import { INTERVALO_AREA_RODA } from "./relogio-da-edicao";
import { LinhaRevelada } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./cena-competencias.module.css";

// A roda das competências: as dez do checklist do mentor em volta de um
// círculo, como a Roda da Vida da jovem. O anel de dentro é o começo, o de
// fora é agora. A marcação é binária, então cada fatia acende ou não.

const C = 160;
const ANEL_FORA = { de: 114, ate: 142 };
// O que cresceu sai mais longe do centro: a diferença não fica só na cor.
const ANEL_CRESCEU = { de: 114, ate: 152 };
const ANEL_DENTRO = { de: 80, ate: 106 };
const TOQUE = { de: 66, ate: 156 };
const FOLGA = 0.035;
const CURVA = [0.22, 0.8, 0.2, 1] as const;

function polar(ang: number, r: number) {
  return [C + Math.cos(ang) * r, C + Math.sin(ang) * r] as const;
}

function fatia(indice: number, total: number, anel: { de: number; ate: number }, folga = FOLGA) {
  const passo = (Math.PI * 2) / total;
  const a0 = -Math.PI / 2 + indice * passo + folga;
  const a1 = -Math.PI / 2 + (indice + 1) * passo - folga;
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = polar(a0, anel.ate);
  const [x1, y1] = polar(a1, anel.ate);
  const [x2, y2] = polar(a1, anel.de);
  const [x3, y3] = polar(a0, anel.de);
  const f = (n: number) => n.toFixed(2);
  return [
    `M ${f(x0)} ${f(y0)}`,
    `A ${anel.ate} ${anel.ate} 0 ${grande} 1 ${f(x1)} ${f(y1)}`,
    `L ${f(x2)} ${f(y2)}`,
    `A ${anel.de} ${anel.de} 0 ${grande} 0 ${f(x3)} ${f(y3)}`,
    "Z",
  ].join(" ");
}

const COR_AGORA: Record<MovimentoCompetencia, string> = {
  cresceu: "#FFD531",
  manteve: "#c5df8d",
  unica: "#c5df8d",
  recuou: "rgba(250, 248, 240, 0.1)",
  desenvolvendo: "rgba(250, 248, 240, 0.1)",
};

function estado(v: boolean | null) {
  return v == null ? "Sem marcação" : v ? "Já faço bem" : "Preciso desenvolver";
}

function Manchete({ itens }: { itens: readonly ItemCompetencia[] }) {
  const leitura = leituraDasCompetencias(itens);
  const n = leitura.cresceram.length;
  if (n === 0) return <>{leitura.manchete}</>;
  // A parte que muda fica na tinta da etapa; o sujeito fica no texto.
  const [sujeito, verbo] =
    n === 1
      ? [leitura.cresceram[0].curto, "virou “já faço bem”"]
      : [leitura.manchete.replace(/ viraram .*$/u, ""), "viraram “já faço bem”"];
  return (
    <>
      {sujeito} <span className={styles.realce}>{verbo}</span>
    </>
  );
}

export function CenaCompetencias({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "competencias" }>;
  parado: boolean;
}) {
  const { itens, jaFacoBemInicio, jaFacoBemFim, total } = tela.competencias;
  if (itens && itens.length >= 3)
    return <RodaDasCompetencias itens={itens} titulo={tela.tituloAcessivel} parado={parado} />;
  return (
    <ContagemDasCompetencias
      inicio={jaFacoBemInicio}
      fim={jaFacoBemFim}
      total={total}
      titulo={tela.tituloAcessivel}
      parado={parado}
    />
  );
}

function RodaDasCompetencias({
  itens,
  titulo,
  parado,
}: {
  itens: readonly ItemCompetencia[];
  titulo: string;
  parado: boolean;
}) {
  const leitura = useMemo(() => leituraDasCompetencias(itens), [itens]);
  const passeio = leitura.cresceram.length > 0 ? leitura.cresceram : itens.filter((i) => i.fim);
  const pausas = useMemo(
    () => Array<number>(passeio.length > 1 ? passeio.length : 0).fill(INTERVALO_AREA_RODA),
    [passeio.length],
  );
  const [escolha, escolher] = useState<string | null>(null);
  const [verComeco, setVerComeco] = useState(false);
  const passo = useBatida(pausas, parado || escolha !== null);
  const ativo =
    itens.find((i) => i.id === escolha) ??
    passeio[passo % Math.max(1, passeio.length)] ??
    itens[0];
  const contaComeco = itens.filter((i) => i.inicio).length;
  const contaAgora = itens.filter((i) => i.fim).length;
  const temComeco = itens.some((i) => i.inicio != null);
  const temAgora = itens.some((i) => i.fim != null);
  const mostrandoComeco = verComeco && temComeco;
  const movimento = movimentoDa(ativo);

  const teclar = (e: KeyboardEvent, id: string) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    escolher(id);
  };

  return (
    <section aria-label={titulo} className={styles.cena} data-competencias="true" data-parado={parado || undefined}>
      <h2 className={styles.manchete}>
        <LinhaRevelada parado={parado}>
          <Manchete itens={itens} />
        </LinhaRevelada>
      </h2>

      {temComeco && temAgora && (
        <div role="group" aria-label="Avaliação exibida" className={styles.chips} data-no-story-tap="true">
          {(["comeco", "agora"] as const).map((qual) => {
            const ligado = mostrandoComeco === (qual === "comeco");
            return (
              <Button
                key={qual}
                variant={null}
                size={null}
                type="button"
                aria-pressed={ligado}
                className={styles.chip}
                data-qual={qual}
                onClick={() => setVerComeco(qual === "comeco")}
              >
                <span aria-hidden className={styles.amostra} data-qual={qual} />
                {qual === "comeco" ? "No começo" : "Agora"}
              </Button>
            );
          })}
        </div>
      )}

      <div className={styles.palco} data-no-story-tap="true">
        <svg viewBox="0 0 320 320" className={styles.roda} role="group" aria-label="Roda das competências">
          {[ANEL_DENTRO, ANEL_FORA].map((anel) => (
            <circle
              key={anel.de}
              cx={C}
              cy={C}
              r={(anel.de + anel.ate) / 2}
              fill="none"
              stroke="rgba(250, 248, 240, 0.06)"
              strokeWidth={anel.ate - anel.de}
            />
          ))}
          {itens.map((item, i) => {
            const m = movimentoDa(item);
            const ligado = item.id === ativo.id;
            const atraso = parado ? 0 : 0.25 + i * 0.06;
            return (
              <g key={item.id} data-movimento={m} data-ativo={ligado || undefined}>
                <motion.path
                  d={fatia(i, itens.length, ANEL_DENTRO)}
                  initial={parado ? false : { opacity: 0 }}
                  animate={{
                    opacity: mostrandoComeco ? 1 : 0.72,
                    fill: item.inicio ? "rgba(250, 248, 240, 0.78)" : "rgba(250, 248, 240, 0.08)",
                  }}
                  transition={{ duration: parado ? 0 : 0.4, delay: atraso, ease: CURVA }}
                  stroke={item.inicio ? "none" : "rgba(250, 248, 240, 0.34)"}
                  strokeDasharray={item.inicio ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <motion.path
                  d={fatia(i, itens.length, m === "cresceu" ? ANEL_CRESCEU : ANEL_FORA)}
                  initial={parado ? false : { opacity: 0, scale: 0.9 }}
                  animate={{
                    opacity: mostrandoComeco ? 0.38 : 1,
                    scale: ligado && !parado ? 1.04 : 1,
                    fill: COR_AGORA[m],
                  }}
                  style={{ transformBox: "view-box", transformOrigin: `${C}px ${C}px` }}
                  transition={{ duration: parado ? 0 : 0.45, delay: ligado ? 0 : atraso + 0.3, ease: CURVA }}
                  stroke={item.fim ? (ligado ? "#FAF8F0" : "none") : "rgba(250, 248, 240, 0.34)"}
                  strokeDasharray={item.fim ? undefined : "3 3"}
                  strokeWidth={ligado ? 2 : 1}
                />
                {/* A fatia inteira é o alvo do toque, dos dois anéis. */}
                <path
                  d={fatia(i, itens.length, TOQUE, 0.01)}
                  fill="transparent"
                  role="button"
                  tabIndex={0}
                  aria-pressed={ligado}
                  aria-label={`${item.rotulo}. No começo: ${estado(item.inicio)}. Agora: ${estado(item.fim)}.`}
                  className={styles.alvo}
                  onClick={() => escolher(item.id)}
                  onKeyDown={(e) => teclar(e, item.id)}
                />
              </g>
            );
          })}
          <text x={C} y={C - 4} textAnchor="middle" className={styles.numero}>
            {mostrandoComeco ? contaComeco : contaAgora}
          </text>
          <text x={C} y={C + 22} textAnchor="middle" className={styles.legenda}>
            de {itens.length} em
          </text>
          <text x={C} y={C + 38} textAnchor="middle" className={styles.legenda}>
            “já faço bem”
          </text>
        </svg>
      </div>

      <div className={styles.leitura}>
        <p className="sr-only" aria-live={escolha ? "polite" : "off"} aria-atomic="true">
          {ativo.rotulo}. No começo: {estado(ativo.inicio)}. Agora: {estado(ativo.fim)}.
        </p>
        <div aria-hidden className={styles.cartao} data-movimento={movimento}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div
              key={ativo.id}
              className={styles.cartaoMiolo}
              initial={parado ? false : { opacity: 0, y: 4, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={parado ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -3, transition: { duration: 0.12 } }}
              transition={{ duration: parado ? 0 : 0.27, ease: CURVA }}
            >
              <p className={styles.competencia}>{ativo.rotulo}</p>
              <p className={styles.passagem}>
                <span>{estado(ativo.inicio)}</span>
                <span aria-hidden className={styles.seta}>→</span>
                <strong>{estado(ativo.fim)}</strong>
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
        <p className={styles.dica}>Toque numa fatia pra ver o começo e o agora.</p>
      </div>
    </section>
  );
}

/** Edições salvas antes da roda só têm as contagens: os anéis acendem pela
 *  quantidade, sem dizer qual competência é qual. */
function ContagemDasCompetencias({
  inicio,
  fim,
  total,
  titulo,
  parado,
}: {
  inicio: number | null;
  fim: number | null;
  total: number;
  titulo: string;
  parado: boolean;
}) {
  const delta = inicio != null && fim != null ? fim - inicio : null;
  const fatias = Math.max(1, total);
  return (
    <section aria-label={titulo} className={styles.cena} data-competencias="true" data-parado={parado || undefined}>
      <h2 className={styles.manchete}>
        <LinhaRevelada parado={parado}>
          {delta != null && delta > 0 ? (
            <>
              Mais {delta} em <span className={styles.realce}>“já faço bem”</span>
            </>
          ) : (
            "O que você já faz bem na hora de orientar"
          )}
        </LinhaRevelada>
      </h2>
      <div className={styles.palco}>
        <svg viewBox="0 0 320 320" className={styles.roda} role="img"
          aria-label={`Já faço bem: ${inicio != null ? `${inicio} no começo, ` : ""}${fim != null ? `${fim} agora, ` : ""}de ${total}.`}>
          {Array.from({ length: fatias }, (_, i) => (
            <g key={i}>
              {inicio != null && (
                <path d={fatia(i, fatias, ANEL_DENTRO)}
                  fill={i < inicio ? "rgba(250, 248, 240, 0.78)" : "rgba(250, 248, 240, 0.08)"} />
              )}
              {fim != null && (
                <motion.path d={fatia(i, fatias, ANEL_FORA)}
                  initial={parado ? false : { opacity: 0 }} animate={{ opacity: 1 }}
                  transition={{ duration: parado ? 0 : 0.4, delay: parado ? 0 : 0.2 + i * 0.06 }}
                  fill={i < fim ? "#c5df8d" : "rgba(250, 248, 240, 0.08)"} />
              )}
            </g>
          ))}
          <text x={C} y={C - 4} textAnchor="middle" className={styles.numero}>{fim ?? inicio}</text>
          <text x={C} y={C + 22} textAnchor="middle" className={styles.legenda}>de {total} em</text>
          <text x={C} y={C + 38} textAnchor="middle" className={styles.legenda}>“já faço bem”</text>
        </svg>
      </div>
      {inicio != null && fim != null && (
        <p className={cn(styles.dica, styles.contagem)}>
          {inicio} no começo, {fim} agora
        </p>
      )}
    </section>
  );
}
