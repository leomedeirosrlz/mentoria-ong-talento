"use client";

import { motion, useTransform, type MotionValue, type Transition } from "motion/react";
import { FADE } from "./use-olhar";
import type { Forma, Pose } from "./liza-pose";

// Olho da Liza: globo escuro com íris dourada, pálpebra e uma linha de cílios
// cheios que termina em asa no canto externo. A linha é o que dá o olhar dela,
// então nunca some: desce com a pálpebra, vira para baixo na piscada e continua
// nos olhos fechados (alegria e sono).
//
// Tudo é desenhado para o lado direito (canto externo em +x) e espelhado por
// `lado`. São duas camadas porque o globo é recortado pelo rosto e os cílios
// não: quando ela olha para o lado, a ponta passa da silhueta.

const TINTA = "var(--brand-ink)";
/** um tom abaixo do corpo: baixa a pálpebra e ela aparece como pálpebra */
const PALPEBRA = "color-mix(in oklch, var(--brand-lime), black 9%)";
/** altura da linha de cílios em repouso, em fração de ry */
const ALTURA_LINHA = 0.92;
/** onde o olho fecha na piscada, em fração de ry abaixo do centro */
const LINHA_FECHADO = 0.2;

/** duas cúbicas (topo/base) com a mesma estrutura em toda pose, para a
 *  transição interpolar os números. Cúbica, não quadrática: com Q as pontas
 *  saíam em cúspide e o olho lia como losango */
export const olhoPath = (rx: number, ry: number, topo: number, baixo: number) =>
  `M ${-rx} 0C${-rx} ${-ry * 1.333 * topo} ${rx} ${-ry * 1.333 * topo} ${rx} 0C${rx} ${ry * 1.333 * baixo} ${-rx} ${ry * 1.333 * baixo} ${-rx} 0Z`;

const n = (v: number) => Math.round(v * 100) / 100;

/** cílio cheio: raiz larga, corpo curvo e ponta fina (raiz, controle, ponta) */
function cilio(px: number, py: number, cx: number, cy: number, tx: number, ty: number, w: number) {
  const dx = cx - px;
  const dy = cy - py;
  const m = Math.hypot(dx, dy) || 1;
  const nx = (-dy / m) * w;
  const ny = (dx / m) * w;
  return `M${n(px + nx)} ${n(py + ny)}Q${n(cx + nx * 0.8)} ${n(cy + ny * 0.8)} ${tx} ${ty}Q${n(cx - nx * 0.55)} ${n(cy - ny * 0.55)} ${n(px - nx)} ${n(py - ny)}Z`;
}

const ASA =
  "M-13.8 -6.2C-10.6 -16 -5 -20.6 1.2 -20.6C8.4 -20.6 13.6 -16.8 15.8 -11C16.6 -9.7 18 -9.4 19.8 -10.3C18.8 -6.8 16.8 -5 14 -4.6C11.8 -11.4 7 -15.2 1 -15.2C-5 -15.2 -10.2 -12 -13.8 -6.2Z";
// um path por cílio: juntos num `d` só, os contornos opostos se anulam onde
// se cruzam e abrem frestas na raiz
const CILIOS = [ASA, cilio(13, -10.6, 20, -12.8, 23.4, -18, 2), cilio(9.2, -14.6, 14.6, -18.8, 16.2, -24.2, 1.9)];
// abaixo de 40px o par funde num borrão: fica a asa e um cílio mais grosso
const CILIOS_MINI = [ASA, cilio(11.6, -12, 18.4, -14.8, 21.4, -20.4, 2.5)];

const ARCO_CILIOS = [cilio(15.6, 1.4, 21, 1.2, 23.6, -3.6, 1.8), cilio(13, -3.4, 17.6, -5.4, 19.4, -10.4, 1.7)];
const FENDA_CILIOS = [cilio(11, 3.6, 15.8, 6, 18.4, 11, 1.8), cilio(6.6, 7, 10.2, 11, 11, 16.2, 1.7)];

const Cilios = ({ formas }: { formas: string[] }) => formas.map((d) => <path key={d} d={d} />);

type Props = {
  parte: "globo" | "cilios";
  lado: -1 | 1;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  pose: Pose;
  ox: MotionValue<number>;
  oy: MotionValue<number>;
  hx: MotionValue<number>;
  abertura: MotionValue<number>;
  transicao: Transition;
  detalhe: boolean;
  mini: boolean;
  irisId: string;
};

export function Olho({
  parte,
  lado,
  cx,
  cy,
  rx,
  ry,
  pose,
  ox,
  oy,
  hx,
  abertura,
  transicao,
  detalhe,
  mini,
  irisId,
}: Props) {
  const forma: Forma = lado === 1 ? (pose.formaDir ?? pose.forma) : pose.forma;
  const oval = forma === "oval";
  // cético: a pálpebra de cima desce só num olho
  const topo = lado === 1 ? pose.topoDir * pose.olhoTopo : pose.olhoTopo;
  const palpebra = detalhe ? pose.palpebra : -1;
  // a linha monta no que estiver mais baixo: o topo do olho ou a pálpebra
  const linhaY = Math.max((1 - topo * pose.sy) * ry, palpebra * 2 * ry + (ALTURA_LINHA - 0.825) * ry);

  const piscadaY = useTransform(abertura, (v) => (1 - v) * (0.72 + LINHA_FECHADO) * ry);
  const piscadaVira = useTransform(abertura, (v) => 1 - (1 - v) * 1.5);

  return (
    <motion.g style={{ x: ox, y: oy }}>
      <g transform={`translate(${cx} ${cy})`}>
        <motion.g
          initial={false}
          animate={{ rotate: lado * pose.olhoTilt }}
          transition={transicao}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          {parte === "globo" ? (
            <Globo
              lado={lado}
              rx={rx}
              ry={ry}
              topo={topo}
              pose={pose}
              oval={oval}
              hx={hx}
              abertura={abertura}
              transicao={transicao}
              detalhe={detalhe}
              mini={mini}
              irisId={irisId}
            />
          ) : (
            <g transform={`scale(${lado} 1)`} fill={TINTA}>
              <motion.g
                initial={false}
                animate={{ opacity: oval ? 1 : 0, y: linhaY, scaleX: oval ? pose.sx : 0.9 }}
                transition={{ default: transicao, opacity: FADE }}
              >
                <motion.g style={{ y: piscadaY }}>
                  <motion.g
                    style={{ scaleY: piscadaVira, transformBox: "fill-box", transformOrigin: "50% 62%" }}
                  >
                    <g transform="rotate(-4)">
                      <Cilios formas={mini ? CILIOS_MINI : CILIOS} />
                    </g>
                  </motion.g>
                </motion.g>
              </motion.g>

              {/* alegria: o olho vira um arco, com os cílios saindo da ponta */}
              <motion.g
                initial={false}
                animate={{ opacity: forma === "arco" ? 1 : 0, y: forma === "arco" ? 0 : 3, scale: forma === "arco" ? 1 : 0.8 }}
                transition={{ default: transicao, opacity: FADE }}
              >
                <path
                  d={`M${-rx * 1.1} ${ry * 0.18}Q0 ${-ry * 0.95} ${rx * 1.15} ${ry * 0.12}`}
                  fill="none"
                  stroke={TINTA}
                  strokeWidth={mini ? 5.6 : 4.4}
                  strokeLinecap="round"
                />
                {!mini && <Cilios formas={ARCO_CILIOS} />}
              </motion.g>

              {/* tonto: apertados > <, lê em qualquer tamanho */}
              <motion.g
                initial={false}
                animate={{ opacity: forma === "aperto" ? 1 : 0, scaleX: forma === "aperto" ? 1 : 0.6 }}
                transition={{ default: transicao, opacity: FADE }}
              >
                <path
                  d={`M${rx * 0.75} ${-ry * 0.5}L${-rx * 0.55} 0L${rx * 0.75} ${ry * 0.5}`}
                  fill="none"
                  stroke={TINTA}
                  strokeWidth={detalhe ? 4 : 5.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.g>

              {/* sono: linha curva; preenchida lia como raiva */}
              <motion.g
                initial={false}
                animate={{ opacity: forma === "fenda" ? 1 : 0, y: forma === "fenda" ? 0 : 3 }}
                transition={{ default: transicao, opacity: FADE }}
              >
                <path
                  d={`M${-rx * 0.85} ${ry * 0.06}Q0 ${ry * 0.85} ${rx * 0.85} ${ry * 0.06}`}
                  fill="none"
                  stroke={TINTA}
                  strokeWidth={mini ? 5.4 : 4.2}
                  strokeLinecap="round"
                />
                {!mini && <Cilios formas={FENDA_CILIOS} />}
              </motion.g>

              {detalhe && <Sobrancelha pose={pose} lado={lado} ry={ry} transicao={transicao} />}
            </g>
          )}
        </motion.g>
      </g>
    </motion.g>
  );
}

function Globo({
  lado,
  rx,
  ry,
  topo,
  pose,
  oval,
  hx,
  abertura,
  transicao,
  detalhe,
  mini,
  irisId,
}: Pick<Props, "lado" | "rx" | "ry" | "pose" | "hx" | "abertura" | "transicao" | "detalhe" | "mini" | "irisId"> & {
  topo: number;
  oval: boolean;
}) {
  const baixa = topo < 0.75;
  return (
    <>
      <motion.g
        initial={false}
        animate={{ scaleX: oval ? pose.sx : 0.8, scaleY: oval ? pose.sy : 0.25, opacity: oval ? 1 : 0 }}
        transition={{ default: transicao, opacity: FADE }}
      >
        <motion.g style={{ scaleY: abertura, transformOrigin: "50% 60%" }}>
          <motion.path
            initial={false}
            animate={{ d: olhoPath(rx, ry, topo, pose.olhoBaixo) }}
            transition={transicao}
            fill={TINTA}
          />
          <motion.path
            initial={false}
            animate={{ d: olhoPath(rx - 2.1, ry - 2.1, topo, pose.olhoBaixo), opacity: pose.brilhoExtra ? 1 : 0.9 }}
            transition={{ default: transicao, opacity: FADE }}
            fill={`url(#${irisId})`}
          />
          {/* o reflexo anda ao contrário do olhar; com a pálpebra baixa ele
              encolhe e desce para não sair da tinta */}
          <motion.g
            style={{ x: hx, transformBox: "fill-box", transformOrigin: "center" }}
            initial={false}
            animate={{ opacity: oval && topo >= 0.35 ? 1 : 0, y: baixa ? ry * 0.15 : 0, scale: baixa ? 0.82 : 1 }}
            transition={{ opacity: FADE, default: transicao }}
          >
            <circle cx={rx * 0.32} cy={-ry * 0.33} r={rx * (mini ? 0.36 : 0.34)} fill="#fff" />
            {!mini && (
              <motion.circle
                cx={-rx * 0.34}
                cy={ry * 0.38}
                r={rx * 0.15}
                fill="#fff"
                initial={false}
                animate={{ opacity: pose.brilhoExtra ? 1 : 0.85, scale: pose.brilhoExtra ? 1.45 : 1 }}
                transition={FADE}
              />
            )}
          </motion.g>
        </motion.g>
      </motion.g>

      {/* a pálpebra só existe em cima do olho: recortada pela forma dele,
          em repouso não sobra mancha na testa */}
      {detalhe && (
        <>
          <clipPath id={`${irisId}-palpebra${lado}`}>
            <motion.path
              initial={false}
              animate={{ d: olhoPath(rx + 0.5, ry + 0.5, topo * pose.sy, pose.olhoBaixo) }}
              transition={transicao}
            />
          </clipPath>
          <g clipPath={`url(#${irisId}-palpebra${lado})`}>
            <motion.path
              initial={false}
              animate={{ y: pose.palpebra * ry * 2, opacity: oval ? 1 : 0 }}
              transition={{ default: transicao, opacity: FADE }}
              d={`M${-rx * 1.3} ${-ry - 26}H${rx * 1.3}V${-ry}Q0 ${-ry * 0.65} ${-rx * 1.3} ${-ry}Z`}
              fill={PALPEBRA}
            />
          </g>
        </>
      )}
    </>
  );
}

/** Uma sobrancelha só, que sobe, desce e gira: some em repouso e aparece
 *  quando a expressão precisa dela. Giro positivo sobe o canto interno
 *  (aflita, acolhedora); negativo desce (brava). */
function Sobrancelha({ pose, lado, ry, transicao }: { pose: Pose; lado: -1 | 1; ry: number; transicao: Transition }) {
  const s = lado === -1 ? pose.sobrEsq : pose.sobrDir;
  return (
    <motion.g
      initial={false}
      animate={{ opacity: s ? 1 : 0, y: s ? -s.alto : 3, rotate: s ? s.giro : 0 }}
      transition={{ default: transicao, opacity: FADE }}
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
    >
      <path d={`M-7.4 ${-ry - 5.2}Q0.6 ${-ry - 11.4} 9.6 ${-ry - 4.6}Q0.8 ${-ry - 8.2} -7.4 ${-ry - 5.2}Z`} stroke={TINTA} strokeWidth={1.1} strokeLinejoin="round" />
    </motion.g>
  );
}
