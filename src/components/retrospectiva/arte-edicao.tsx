"use client";

import { useId } from "react";
import { AnimatePresence, motion, type MotionValue } from "motion/react";
import styles from "./edicao.module.css";

export const TINTAS = {
  abertura: {
    papel: "#132521",
    texto: "#f4f3dd",
    tinta: "#d9f382",
    sombra: "#669a69",
  },
  primeira_conversa: {
    papel: "#f5ecd5",
    texto: "#263226",
    tinta: "#a23a25",
    sombra: "#d98555",
  },
  encontros_horas: {
    papel: "#ff9978",
    texto: "#361e24",
    tinta: "#5c2838",
    sombra: "#ca5147",
  },
  combinados: {
    papel: "#e0d1ed",
    texto: "#302238",
    tinta: "#67457d",
    sombra: "#a68bb9",
  },
  roda: {
    papel: "#153f38",
    texto: "#eeefd8",
    tinta: "#ace2ad",
    sombra: "#438c76",
  },
  escolha: {
    papel: "#28243e",
    texto: "#fff1dd",
    tinta: "#ffae94",
    sombra: "#ad6981",
  },
  card: {
    papel: "#172622",
    texto: "#f8f3df",
    tinta: "#b7cb82",
    sombra: "#55725c",
  },
} as const;

export type EtapaRetroId = keyof typeof TINTAS;

type Ponto = readonly [number, number];
type Curva = readonly [Ponto, Ponto, Ponto, Ponto, Ponto, Ponto, Ponto];

// As sete gravuras usam os mesmos pontos de controle. Assim cada faixa de tinta
// atravessa o corte, inclusive ao voltar ou saltar capítulos na edição curta.
function perfil(etapa: EtapaRetroId, t: number): Curva {
  switch (etapa) {
    case "abertura":
      return [
        [-40, 286 + t * 105],
        [82, 351 - t * 106],
        [94 + t * 94, 72 - t * 80],
        [200 + t * 64, 75 + t * 80],
        [308 + t * 42, 81 + t * 159],
        [326 + t * 73, -26 + t * 94],
        [449, -41 + t * 149],
      ];
    case "primeira_conversa": {
      const x = t * 126,
        y = t * 68;
      return [
        [22 + x, 312],
        [95 + x, 254],
        [127 + x, 210 - y],
        [141 + x, 168 - y],
        [163 + x, 105 - y],
        [219 + x, 54 - y],
        [462, 84 - y],
      ];
    }
    case "encontros_horas": {
      const angulo = Math.PI * (1.02 + 0.54 * t);
      const ponto = (r: number): Ponto => [
        365 + Math.cos(angulo) * r,
        286 + Math.sin(angulo) * r,
      ];
      return [
        ponto(178),
        ponto(185),
        ponto(196),
        ponto(208),
        ponto(220),
        ponto(234),
        ponto(250),
      ];
    }
    case "combinados":
      return [
        [-38 + t * 84, 298 + t * 54],
        [39 + t * 91, 254 + t * 55],
        [108 + t * 88, 178 + t * 77],
        [173 + t * 78, 107 + t * 83],
        [229 + t * 83, 143 + t * 48],
        [275 + t * 76, 147 + t * 40],
        [441, 82 + t * 54],
      ];
    case "roda": {
      const angulo = Math.PI * (1.02 + t * 0.55);
      const ponto = (r: number): Ponto => {
        const curva = angulo - 0.15 * (r / 246);
        return [386 + Math.cos(curva) * r, 286 + Math.sin(curva) * r];
      };
      return [
        ponto(14),
        ponto(46),
        ponto(78),
        ponto(122),
        ponto(166),
        ponto(208),
        ponto(246),
      ];
    }
    case "escolha":
      return [
        [-25, 282 + t * 58],
        [81, 263 + t * 109],
        [171 - t * 21, 255 - t * 120],
        [180 + t * 30, 152 - t * 50],
        [195 + t * 80, 33 - t * 33],
        [282 + t * 35, -17 + t * 31],
        [466, 0 + t * 65],
      ];
    case "card":
      return [
        [83 + t * 30, 330],
        [108 + t * 35, 277 + t * 18],
        [135 + t * 39, 259 + t * 12],
        [173 + t * 39, 231 + t * 11],
        [203 + t * 31, 211 + t * 9],
        [295 + t * 33, 150 + t * 21],
        [455, 24 + t * 50],
      ];
  }
}

const TOTAL_FAIXAS = 12;
const COBERTURA: Record<EtapaRetroId, number> = {
  abertura: 0.64,
  primeira_conversa: 0.24,
  encontros_horas: 0.72,
  combinados: 0.4,
  roda: 0.6,
  escolha: 0.68,
  card: 0.34,
};

function faixa(etapa: EtapaRetroId, i: number): string {
  const a = perfil(etapa, i / TOTAL_FAIXAS);
  const b = perfil(etapa, (i + COBERTURA[etapa]) / TOTAL_FAIXAS);
  return `M ${a[0]} C ${a[1]} ${a[2]} ${a[3]} C ${a[4]} ${a[5]} ${a[6]} L ${b[6]} C ${b[5]} ${b[4]} ${b[3]} C ${b[2]} ${b[1]} ${b[0]} Z`;
}

const CHAPAS = Object.fromEntries(
  (Object.keys(TINTAS) as EtapaRetroId[]).map((etapa) => [
    etapa,
    Array.from({ length: TOTAL_FAIXAS }, (_, i) => faixa(etapa, i)),
  ]),
) as Record<EtapaRetroId, string[]>;

function linha(etapa: EtapaRetroId, t: number) {
  const p = perfil(etapa, t);
  return `M ${p[0]} C ${p[1]} ${p[2]} ${p[3]} C ${p[4]} ${p[5]} ${p[6]}`;
}

// Os detalhes ficam na margem da folha: o vinco da agenda, o mostrador das
// horas, a dobra do papel e as perfurações da tira que a pessoa rebobina.
function Detalhe({ etapa }: { etapa: EtapaRetroId }) {
  const { tinta, sombra, papel } = TINTAS[etapa];
  switch (etapa) {
    case "primeira_conversa":
      return (
        <g className={styles.folha}>
          <path
            d="M195 285 Q314 267 365 201 Q398 152 429 148 L438 320Z"
            fill={sombra}
          />
          <path
            d="M195 285 Q297 267 315 218 Q337 189 365 201 Q329 263 195 285Z"
            fill={tinta}
          />
        </g>
      );
    case "encontros_horas":
      return (
        <g fill="none" stroke={tinta}>
          <circle cx="365" cy="286" r="164" strokeWidth="2" />
          <circle cx="365" cy="286" r="258" strokeWidth="1" />
          <path
            className={styles.ponteiroRelogio}
            d="M365 286 L221 148 L370 279Z"
            fill={tinta}
          />
        </g>
      );
    case "combinados":
      return (
        <g className={styles.folha}>
          <path d="M74 289 L272 159 L442 199 L435 318Z" fill={sombra} />
          <path d="M74 289 Q211 236 272 159 L245 250 Z" fill={tinta} />
          <path d="M245 250 L438 196" stroke={papel} strokeWidth="2" />
        </g>
      );
    case "escolha":
      return (
        <g fill="none" strokeLinecap="butt">
          <path d={linha(etapa, 0.43)} stroke={tinta} strokeWidth="38" />
          <path
            className={styles.furos}
            d={linha(etapa, 0.43)}
            stroke={papel}
            strokeWidth="6"
            strokeDasharray="6 12"
          />
          <path d={linha(etapa, 0.93)} stroke={sombra} strokeWidth="2" />
        </g>
      );
    case "card":
      return (
        <path
          fill="none"
          stroke={tinta}
          strokeWidth="1.6"
          d="M234 257v-27h28 M324 183v-27h28 M380 129v-27h28"
        />
      );
    default:
      return null;
  }
}

interface ArteEdicaoProps {
  etapa: EtapaRetroId;
  parado: boolean;
  emRegistro: boolean;
  desvio: MotionValue<number>;
  pressao: MotionValue<number>;
}

export function ArteEdicao({
  etapa,
  parado,
  emRegistro,
  desvio,
  pressao,
}: ArteEdicaoProps) {
  const matrizId = useId();
  const paleta = TINTAS[etapa];
  const duracao = parado ? 0 : 0.62;
  return (
    <div
      aria-hidden="true"
      className={styles.gravura}
      data-edicao={etapa}
      data-parado={parado}
      data-registro={emRegistro}
    >
      <motion.div
        className="absolute inset-0"
        style={{ x: desvio, y: pressao }}
      >
        <svg className={styles.matriz} viewBox="0 0 400 275" aria-hidden="true">
          <defs>
            <g id={matrizId}>
              {CHAPAS[etapa].map((d, i) => (
                <motion.path
                  key={i}
                  initial={false}
                  animate={{
                    d,
                    fill: i % 4 === 0 ? paleta.sombra : paleta.tinta,
                  }}
                  transition={{
                    duration: duracao,
                    delay: parado ? 0 : i * 0.008,
                    ease: [0.48, 0, 0.18, 1],
                  }}
                />
              ))}
            </g>
          </defs>
          <g className={styles.impressao}>
            <use href={`#${matrizId}`} />
          </g>
          <AnimatePresence initial={false}>
            <motion.g
              key={etapa}
              className={styles.silhueta}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: parado ? 0 : 0.26 }}
            >
              <Detalhe etapa={etapa} />
            </motion.g>
          </AnimatePresence>
        </svg>
        <svg
          className={styles.contraprova}
          viewBox="0 0 400 275"
          aria-hidden="true"
        >
          <g className={styles.impressao}>
            <use href={`#${matrizId}`} />
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
