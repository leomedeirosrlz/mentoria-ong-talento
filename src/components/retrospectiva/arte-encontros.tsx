"use client";

import { useContext, useEffect, useId, useMemo, useRef } from "react";
import { passoDaContagem, seguirContagem } from "./contagem-curva";
import {
  cronogramaFolhas,
  estadoDaFolha,
  normalizarMesesCalendario,
  type EstadoDaFolha,
} from "./calendario-dados";
import { TempoDaCena } from "./use-batida";
import styles from "./arte-encontros.module.css";

function GraoDePapel({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width="144" height="144" patternUnits="userSpaceOnUse">
        <image href="/demo/retrospectiva-grao.png" width="144" height="144" />
      </pattern>
    </defs>
  );
}

function Papel({ d, cor, grao }: { d: string; cor: string; grao: string }) {
  return (
    <>
      <path d={d} fill={cor} />
      <path d={d} fill={`url(#${grao})`} className={styles.grao} />
    </>
  );
}

function Conversa() {
  const grao = useId();
  return (
    <svg className={styles.conversa} viewBox="0 0 224 196" fill="none">
      <GraoDePapel id={grao} />
      <g className={styles.pergunta}>
        <Papel
          grao={grao}
          cor="#888128"
          d="M6 66C-3 1 136-19 152 42Q162 114 74 117L38 145L42 111Q12 100 6 66"
        />
        <Papel
          grao={grao}
          cor="#ffdf5d"
          d="M5 57C-3 0 136-25 152 40Q162 103 71 108L36 136L40 102Q10 93 5 57"
        />
        <path stroke="#fff4b6" strokeWidth="3" d="M12 53C21 21 65 3 106 10" />
        <g stroke="#353925" strokeWidth="8" strokeLinecap="round">
          <path d="M42 48l67-12M47 69l38-7" />
        </g>
      </g>
      <g className={styles.resposta}>
        <Papel
          grao={grao}
          cor="#548741"
          d="M84 114C89 56 225 70 218 132Q216 164 187 172L193 195L153 174Q77 167 84 114"
        />
        <Papel
          grao={grao}
          cor="#ccf291"
          d="M84 105C89 47 225 61 218 123Q216 155 187 163L193 186L153 165Q77 158 84 105"
        />
        <path
          stroke="#f2ffca"
          strokeWidth="3"
          d="M92 98C112 51 205 77 212 107"
        />
        <g fill="#243526">
          <circle cx="117" cy="108" r="7" />
          <circle cx="148" cy="114" r="7" />
          <circle cx="179" cy="120" r="7" />
        </g>
      </g>
      <path
        stroke="#f5f5dc"
        strokeWidth="5"
        d="M175 46l17-25M190 57l26-9M60 155l-6 23M42 154l-22 14"
      />
    </svg>
  );
}

// Porta entreaberta com luz: "ver a profissão por dentro". O avião de papel
// fica para o cartaz final.
function Porta() {
  const grao = useId();
  return (
    <svg className={styles.porta} viewBox="0 0 240 210" fill="none">
      <GraoDePapel id={grao} />
      <g className={styles.luz}>
        <Papel grao={grao} cor="#ffe98a" d="M118 178L236 206L22 206Z" />
        <Papel grao={grao} cor="#fff7d8" d="M122 176L196 200L58 200Z" />
      </g>
      <Papel
        grao={grao}
        cor="#4b7658"
        d="M64 24Q64 8 80 8H160Q176 8 176 24V180H64Z"
      />
      <Papel
        grao={grao}
        cor="#fff2b8"
        d="M76 26Q76 20 82 20H158Q164 20 164 26V180H76Z"
      />
      <g className={styles.dentro}>
        <path fill="#f7db58" d="M96 64h50v6H96zM96 78h34v6H96z" />
        <circle cx="136" cy="128" r="9" fill="#6dc6c6" />
        <path
          fill="#6dc6c6"
          d="M122 180Q122 148 136 146Q150 148 150 180Z"
        />
        <path
          fill="#4ca9c2"
          d="M100 180V150Q100 140 110 140Q116 140 116 150V180Z"
        />
      </g>
      <g className={styles.folhaPorta}>
        <Papel grao={grao} cor="#75988a" d="M76 20L18 2V206L76 180Z" />
        <Papel grao={grao} cor="#bade7b" d="M70 32L28 18V186L70 168Z" />
        <path stroke="#eaffac" strokeWidth="2.5" d="M70 32L28 18" />
        <circle cx="62" cy="108" r="5" fill="#f7db58" />
      </g>
      <path
        className={styles.fagulha}
        stroke="#fbecbe"
        strokeWidth="4"
        strokeLinecap="round"
        d="M198 70l16-14M206 96l22 0M198 122l16 14"
      />
    </svg>
  );
}

const CENTRO_FOLHA = "120 140";

function transformDaFolha(e: EstadoDaFolha) {
  const f = (n: number) => Math.round(n * 100) / 100;
  return `translate(${f(e.x)} ${f(e.y)}) translate(${CENTRO_FOLHA}) rotate(${f(e.giro)}) scale(${f(e.escala)}) translate(-120 -140)`;
}

/**
 * Pilha de folhas de calendário, uma por mês. As folhas se soltam de cima
 * para baixo, na mesma régua do número do título, e a última pousa no mês em
 * que a mentoria terminou, com um tranco e fagulhas. Sem `tempo` ou `parado`,
 * só a última folha, já assentada.
 */
export function ArteCalendario({
  meses,
  parado,
  desktop = false,
}: {
  meses: string[];
  parado: boolean;
  desktop?: boolean;
}) {
  const grao = useId();
  const tempo = useContext(TempoDaCena);
  const raiz = useRef<SVGGElement>(null);
  const fagulhas = useRef<SVGGElement>(null);
  const folhas = useMemo(() => normalizarMesesCalendario(meses), [meses]);
  const n = folhas.length;
  const { duracaoMs, alvo } = cronogramaFolhas(n, desktop);
  const animar = !!tempo && !parado && n > 0;
  const posicaoInicial = animar ? 0 : alvo;
  useEffect(() => {
    const g = raiz.current;
    if (!g || !tempo || !animar) return;
    const sheets = Array.from(
      g.querySelectorAll<SVGGElement>("[data-folha]"),
    ).sort((a, b) => Number(a.dataset.folha) - Number(b.dataset.folha));
    const brilho = fagulhas.current;
    const pouso = 600 + duracaoMs;
    const suave = (a: number, b: number, v: number) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    // O assentamento e as fagulhas passam do pouso: a régua termina antes.
    return seguirContagem(tempo, duracaoMs + 1000, (ms) => {
      const { posicao } = passoDaContagem(ms, alvo, duracaoMs);
      sheets.forEach((el, i) => {
        const e = estadoDaFolha(i, n, posicao);
        el.setAttribute("display", e.visivel ? "inline" : "none");
        if (!e.visivel) return;
        el.setAttribute("transform", transformDaFolha(e));
        el.setAttribute("opacity", String(Math.round(e.opacidade * 100) / 100));
      });
      const depois = Math.max(0, ms - pouso) / 380;
      const tranco =
        depois > 0 && depois < 1
          ? 0.035 * Math.sin(depois * Math.PI * 2.2) * Math.exp(-depois * 3.4)
          : 0;
      g.setAttribute(
        "transform",
        `translate(${CENTRO_FOLHA}) scale(${1 + tranco}) translate(-120 -140)`,
      );
      brilho?.setAttribute(
        "opacity",
        String(suave(pouso, pouso + 140, ms) * (1 - suave(pouso + 500, pouso + 950, ms))),
      );
    });
  }, [tempo, animar, n, alvo, duracaoMs]);
  if (n === 0) return null;
  return (
    <div className={styles.arte} data-arte-encontros="calendario" aria-hidden>
      <svg
        className={styles.folhas}
        viewBox="0 0 240 250"
        fill="none"
        data-calendario-folhas={n}
      >
        <GraoDePapel id={grao} />
        <g className={styles.pilha}>
          <g ref={raiz}>
            {[...folhas.keys()].reverse().map((i) => {
              const e = estadoDaFolha(i, n, posicaoInicial);
              const ultima = i === n - 1;
              return (
                <g
                  key={folhas[i].chave + i}
                  data-folha={i}
                  display={e.visivel ? "inline" : "none"}
                  transform={transformDaFolha(e)}
                  opacity={e.opacidade}
                >
                  <path
                    fill="#8d8a3a"
                    d="M33 48Q33 40 41 40H199Q207 40 207 48V232H33Z"
                  />
                  <Papel
                    grao={grao}
                    cor="#fff4c4"
                    d="M33 41Q33 33 41 33H199Q207 33 207 41V224H33Z"
                  />
                  <path
                    fill={ultima ? "#ffd531" : "#a0c644"}
                    d="M33 41Q33 33 41 33H199Q207 33 207 41V88H33Z"
                  />
                  <path
                    stroke={ultima ? "#fff0a0" : "#d6ee9b"}
                    strokeWidth="2.5"
                    d="M40 40H200"
                  />
                  <text className={styles.anoFolha} x="120" y="73">
                    {folhas[i].ano}
                  </text>
                  <text className={styles.mesFolha} x="120" y="178">
                    {folhas[i].mesCurto}
                  </text>
                </g>
              );
            })}
          </g>
          <g fill="#323232">
            <rect x="78" y="18" width="11" height="26" rx="5.5" />
            <rect x="151" y="18" width="11" height="26" rx="5.5" />
          </g>
          <g
            ref={fagulhas}
            opacity={0}
            stroke="#f3ad42"
            strokeWidth="4"
            strokeLinecap="round"
          >
            <path d="M216 70l16-13M222 104h20M214 138l15 12M24 70l-16-13M18 104H-2M26 138l-15 12" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/** Ilustração dos encontros (conversa) e das sessões (porta entreaberta). */
export function ArteEncontros({ sessao }: { sessao: boolean }) {
  const arte = sessao ? "porta" : "conversa";
  return (
    <div className={styles.arte} data-arte-encontros={arte} aria-hidden>
      {sessao ? <Porta /> : <Conversa />}
    </div>
  );
}
