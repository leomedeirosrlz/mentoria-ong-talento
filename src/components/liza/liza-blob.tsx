"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { motion, useTransform, type MotionValue, type Transition } from "motion/react";
import { cn } from "@/lib/utils";
import { useMedida } from "@/lib/use-medida";
import { Olho } from "./liza-olho";
import { POSE_SORRINDO, poseDe, poseDoHumor, type Humor, type Pose } from "./liza-pose";
import type { LizaEstado, LizaProps } from "./tipos";
import {
  EASE,
  FADE,
  MOLA,
  MOLA_RAPIDA,
  REDUZIDA,
  px2u,
  useAlvoMola,
  useMomento,
  useOlhar,
  usePiscar,
  useReduzido,
  useTagarelar,
} from "./use-olhar";

/** Conceito B — "Blob". Um disco lima cheio de vida no canto da tela:
 *  respira devagar (sempre, bem pouco) e
 *  comunica com o corpo inteiro: espicha quando você chega perto, se encolhe
 *  antes de pular, amassa ao aterrissar, murcha e inclina no erro. Olhos
 *  ovais grandes com cílios discretos no canto externo e pálpebras que
 *  carregam a expressão (atenção, concentração, empatia, desconfiança); a
 *  boquinha muda de forma (sorriso, "o", aberta, reta, onda, triste), mas é
 *  coadjuvante — os olhos falam primeiro. */

const TINTA = "var(--brand-ink)";

/** silhueta de disco: círculo limpo ocupando o viewBox todo */
const CORPO = "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z";

function useBichinho(ativo: boolean) {
  const [humor, setHumor] = useState<Humor>("neutro");
  const toques = useRef<number[]>([]);
  const esfregadas = useRef<number[]>([]);
  const tTimida = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tCochilo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tHumor = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // reset por "estado derivado da render anterior" (mesmo padrão do
  // useMomento): saiu do modo de boa → humor zera; refs/timers limpa no
  // effect abaixo (ref no render é proibido)
  const [ativoAntes, setAtivoAntes] = useState(ativo);
  if (ativoAntes !== ativo) {
    setAtivoAntes(ativo);
    if (!ativo) {
      setHumor("neutro");
    }
  }

  useEffect(() => {
    if (ativo) return;
    toques.current = [];
    esfregadas.current = [];
    clearTimeout(tTimida.current);
    clearTimeout(tCochilo.current);
    clearTimeout(tHumor.current);
  }, [ativo]);

  useEffect(
    () => () => {
      clearTimeout(tTimida.current);
      clearTimeout(tCochilo.current);
      clearTimeout(tHumor.current);
    },
    [],
  );

  const entrar = () => {
    if (!ativo || humor === "tonto" || humor === "irritado") return;
    // carinho = vai-e-volta rápido: cada entrada conta uma esfregada; ~4
    // em seguida e ela fica toda tímida de olho fechado — e cada esfregada
    // a mais renova a corujice (parou o carinho, ela abre o olho sozinha)
    const agora = performance.now();
    esfregadas.current = esfregadas.current.filter((t) => agora - t < 1600);
    esfregadas.current.push(agora);
    if (esfregadas.current.length >= 4 || humor === "timida") {
      esfregadas.current = [];
      setHumor("timida");
      clearTimeout(tHumor.current);
      tHumor.current = setTimeout(() => setHumor("neutro"), 1600);
    }
    // dois jeitos de carinho: as esfregadas lá em cima, ou a mão parada
    // em cima ~2,4s — e se o afago continuar muito, ela cochila
    clearTimeout(tTimida.current);
    tTimida.current = setTimeout(() => setHumor("timida"), 2000);
    clearTimeout(tCochilo.current);
    tCochilo.current = setTimeout(() => setHumor("cochilo"), 5000);
  };

  const sair = () => {
    clearTimeout(tTimida.current);
    clearTimeout(tCochilo.current);
    if (humor === "timida") {
      // a cauda do carinho: fica envergonhada mais um instante antes de
      // abrir o olho de novo
      clearTimeout(tHumor.current);
      tHumor.current = setTimeout(() => setHumor("neutro"), 800);
    } else if (humor === "cochilo") {
      setHumor("neutro");
    }
  };

  const tocar = () => {
    if (!ativo || humor === "tonto") return;
    // toque interrompe carinho: se o timer da mão parada disparasse no
    // meio da reação, timida/cochilo sobrescreveriam emburrada/tonto
    clearTimeout(tTimida.current);
    clearTimeout(tCochilo.current);
    const agora = performance.now();
    toques.current = toques.current.filter((t) => agora - t < 1600);
    toques.current.push(agora);
    const n = toques.current.length;
    if (n < 3) return;
    clearTimeout(tHumor.current);
    if (n >= 5) {
      // atordoado: a contagem zera e tocar não faz nada até ele se
      // recompor (early return lá em cima) — curto, é um susto, não um show
      toques.current = [];
      setHumor("tonto");
      tHumor.current = setTimeout(() => setHumor("neutro"), 1700);
    } else {
      // emburrada não zera a contagem: insistir leva direto pro tonto
      setHumor("irritado");
      tHumor.current = setTimeout(() => setHumor("neutro"), 1900);
    }
  };

  return { humor: ativo ? humor : "neutro", entrar, sair, tocar };
}

type Alvo = Record<string, number | number[]>;

/** Coreografia do corpo e da sombra por estado. Sob reduced motion fica só a
 *  pose estática (inclinação/encolhida do erro, espichada do hover). O humor
 *  do bichinho manda no corpo quando existe — é reação, não trabalho. */
function movimentoDoCorpo({
  efetivo,
  momento,
  festa,
  humor,
  reduzido,
  pose,
  transicao,
  tamanho,
}: {
  efetivo: LizaEstado;
  momento: boolean;
  festa: boolean;
  humor: Humor;
  reduzido: boolean;
  pose: Pose;
  transicao: Transition;
  tamanho: number;
}): { corpo: Alvo; corpoT: Transition } {
  const c = pose.corpo;
  const estatico = {
    corpo: { y: 0, scaleX: c.sx, scaleY: c.sy, rotate: c.rotate },
    corpoT: transicao,
  };
  if (reduzido) return estatico;

  const respira = (amp: number, dur: number) => {
    const loop = { duration: dur, repeat: Infinity, ease: "easeInOut" } as const;
    return {
      ...estatico,
      // volume quase constante: estica em Y, afina um pouco em X
      corpo: { y: 0, scaleX: [1, 1 - amp * 0.55, 1], scaleY: [1, 1 + amp, 1], rotate: 0 },
      corpoT: { default: transicao, scaleX: loop, scaleY: loop },
    };
  };

  // humores de bichinho — nada de deslocamento: o corpo fica plantado e a
  // reação vem da pose. Tonto é a exceção: balança girando no lugar
  // (pivô na base) porque tontura é literalmente perder o equilíbrio.
  if (humor === "tonto") {
    const t: Transition = { duration: 0.9, times: [0, 0.25, 0.55, 0.8, 1], ease: "easeInOut" };
    return {
      corpo: { y: 0, scaleX: [1, 1.02, 1, 1.01, 1], scaleY: [1, 0.97, 1, 0.99, 1], rotate: [0, -6, 5, -3, c.rotate] },
      corpoT: t,
    };
  }
  if (humor === "timida") {
    // ronroninho de carinho: squish macio e devagar, olhos fechados
    const loop = { duration: 2.4, repeat: Infinity, ease: "easeInOut" } as const;
    return {
      corpo: { y: 0, scaleX: [1.02, 1.035, 1.02], scaleY: [0.95, 0.975, 0.95], rotate: 0 },
      corpoT: { default: transicao, scaleX: loop, scaleY: loop },
    };
  }
  if (humor === "irritado") {
    // "hmpf": encolhe num bufo contido e vira o rosto — uma vez, ~0,4s
    const t: Transition = { duration: 0.42, times: [0, 0.4, 1], ease: EASE };
    return {
      corpo: { y: 0, scaleX: [1, 1.06, c.sx], scaleY: [1, 0.9, c.sy], rotate: [0, c.rotate - 2, c.rotate] },
      corpoT: t,
    };
  }
  if (humor === "cochilo") {
    // respiro pesado e fundo — quase dormiu debaixo do seu cursor
    return {
      ...estatico,
      corpo: { y: 0, scaleX: [1, 1 - 0.03 * 0.55, 1], scaleY: [0.96, 0.96 + 0.03, 0.96], rotate: -2 },
      corpoT: { default: transicao, scaleX: { duration: 5.2, repeat: Infinity, ease: "easeInOut" }, scaleY: { duration: 5.2, repeat: Infinity, ease: "easeInOut" } },
    };
  }

  if (festa) {
    const pulo = px2u(5, tamanho);
    // antecipação (agacha) → sobe esticado → cai → amassa → assenta
    const t: Transition = {
      duration: 0.75,
      times: [0, 0.16, 0.46, 0.72, 1],
      ease: [EASE, "easeOut", "easeIn", EASE],
    };
    return {
      corpo: {
        y: [0, 0, -pulo, 0, 0],
        scaleX: [1, 1.07, 0.95, 1.06, 1],
        scaleY: [1, 0.9, 1.06, 0.92, 1],
        rotate: 0,
      },
      corpoT: t,
    };
  }
  if (efetivo === "aberto" && momento) {
    // "boing" de alegria, sem sair do chão
    return {
      ...estatico,
      corpo: { y: 0, scaleX: [1, 0.95, 1.03, 1], scaleY: [1, 1.06, 0.98, 1], rotate: 0 },
      corpoT: { duration: 0.55, times: [0, 0.35, 0.7, 1], ease: EASE },
    };
  }
  if (efetivo === "erro" && momento) {
    // o "ops": um recuo rápido (encolhe) e um balanço curto da cabeça
    // antes de assentar inclinado
    const r = c.rotate;
    return {
      corpo: {
        y: 0,
        scaleX: [1, 1.05, c.sx, c.sx, c.sx],
        scaleY: [1, 0.9, c.sy, c.sy, c.sy],
        rotate: [0, 0, r - 3, r + 2, r],
      },
      corpoT: { duration: 0.6, times: [0, 0.18, 0.45, 0.75, 1], ease: "easeInOut" },
    };
  }
  if (efetivo === "consultando") {
    const flutua = Math.min(px2u(2, tamanho), 2.5);
    const loop = { duration: 2.6, repeat: Infinity, ease: "easeInOut" } as const;
    return {
      corpo: { y: [0, -flutua, 0], scaleX: 1, scaleY: 1, rotate: 0 },
      corpoT: { default: transicao, y: loop },
    };
  }
  if (efetivo === "sonolento") {
    // respiro pesado e perceptível — e a cabeça pende devagar junto,
    // como quem vai cochilando sentado
    const loop = { duration: 5.2, repeat: Infinity, ease: "easeInOut" } as const;
    return {
      ...estatico,
      corpo: { y: 0, scaleX: [1, 0.98, 1], scaleY: [1, 1.035, 1], rotate: [0, -3, -3, 0] },
      corpoT: {
        default: transicao,
        scaleX: loop,
        scaleY: loop,
        rotate: { duration: 5.2, repeat: Infinity, ease: "easeInOut", times: [0, 0.4, 0.7, 1] },
      },
    };
  }
  // falando: respiro mais curto e vivo, o corpo acompanha a fala
  if (efetivo === "falando") return respira(0.018, 2.4);
  if (efetivo === "parado" || efetivo === "aberto" || efetivo === "escrevendo") {
    // respiração de repouso: ~2% de escala — perceptível sem virar "mexendo"
    return respira(0.022, 3.8);
  }
  return estatico;
}

type PropsDoBlob = LizaProps & { estatico?: boolean; sorrindo?: boolean };

/** O SVG de fato — tamanho em px resolvido. Quem pede tamanho de
 *  container não chama isto: chama `LizaBlob` com `responsivo`. */
function BlobSvg({ estado, tamanho, seguirCursor = true, estatico = false, sorrindo = false, className }: PropsDoBlob) {
  const ref = useRef<SVGSVGElement>(null);
  const clipId = `liza-blob-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const reduzido = useReduzido() || estatico;
  const chegou = useMomento(estado);
  const momento = !estatico && chegou;
  const detalhe = tamanho >= 28; // boca, pálpebra, sobrancelha, sombra

  const efetivo: LizaEstado = estado === "pronto" && !momento ? "parado" : estado;
  const festa = estado === "pronto" && momento;

  // bichinho: humor interno por cima do estado — só quando está de boa.
  // "aberto" entra depois da saudação (momento) — a mascote do empty state
  // vira pet assim que para de acenar
  const { humor, entrar, sair, tocar } = useBichinho(
    !estatico && (efetivo === "parado" || efetivo === "atento" || (efetivo === "aberto" && !momento)),
  );

  const pose: Pose = poseDoHumor(humor) ?? (sorrindo ? POSE_SORRINDO : poseDe(efetivo, momento));

  const olhar = useOlhar(ref, {
    seguir: seguirCursor,
    alvo: pose.alvo,
    varrer: efetivo === "escrevendo",
    pensar: efetivo === "consultando",
    reduzido,
  });
  const abertura = usePiscar({
    // sono suspende a piscada: o olho já é uma fenda, não tem o que fechar
    ativo: pose.forma === "oval" && efetivo !== "sonolento" && humor !== "cochilo",
    reduzido,
    lento: efetivo === "consultando",
    gatilho: `${efetivo}:${humor}`,
  });
  const tagarela = useTagarelar(detalhe && pose.boca === "falando", reduzido);
  const inclina = useAlvoMola(efetivo === "atento" ? 1 : 0, reduzido);

  // a proporção do olho no rosto é constante em toda a escala: a
  // interpolação por tamanho (kOlho 28→64px) encolhia o olho conforme o
  // slot media — o px medido ainda amarrava a cara à largura da viewport e
  // no desktop (empty state expandido) ele lia pequeno demais (26% da
  // largura). Agora o olho é sempre 31% da largura e o par ocupa ~18% da
  // área do rosto. O espaçamento entre os olhos (2·dx-2·rx = 11) é o mesmo
  // de antes da mudança (~2,4px no avatar de 22px) — os olhos crescem pra
  // margem, não um contra o outro, e não encostam nem no mini.
  const olhoDims = { rx: 15, ry: 18, cy: 49, dx: 20.5 };
  // cílios em todas as escalas: no mini o par continua, mas mais grosso e
  // mais afastado — as mesmas duas hastes do grande fundiriam num borrão
  // nos avatares da conversa (22/24) e no header (34)
  const mini = tamanho < 40;
  // o olho inteiro viaja no rosto (raio) e o reflexo faz um contra-movimento
  // (hx) — o clássico de mascote; a boca anda ~metade: o rosto "vira" em 3D
  const raio = detalhe ? { x: 8, y: 6 } : { x: 5.5, y: 4.5 };
  const ox = useTransform(olhar.x, (v) => v * raio.x);
  const oy = useTransform(olhar.y, (v) => v * raio.y);
  const bx = useTransform(olhar.x, (v) => v * raio.x * 0.55);
  const by = useTransform(olhar.y, (v) => v * raio.y * 0.45);
  // no hover o corpo inteiro tomba pro lado do cursor, pivotando na base
  const tomba = useTransform([olhar.x, inclina], ([g, k]: number[]) => g * k * 6);
  const hx = useTransform(olhar.x, (v) => v * -1.2);

  const transicao: Transition = reduzido ? REDUZIDA : efetivo === "atento" || humor !== "neutro" ? MOLA_RAPIDA : MOLA;

  const olhos = (parte: "globo" | "cilios") =>
    ([-1, 1] as const).map((lado) => (
      <Olho
        key={lado}
        parte={parte}
        lado={lado}
        cx={50 + lado * olhoDims.dx}
        cy={olhoDims.cy}
        rx={olhoDims.rx}
        ry={olhoDims.ry}
        pose={pose}
        ox={ox}
        oy={oy}
        hx={hx}
        abertura={abertura}
        transicao={transicao}
        detalhe={detalhe}
        mini={mini}
        irisId={`${clipId}-iris`}
      />
    ));

  const { corpo, corpoT } = movimentoDoCorpo({
    efetivo,
    momento,
    festa,
    humor,
    reduzido,
    pose,
    transicao,
    tamanho,
  });

  return (
    <motion.svg
      ref={ref}
      viewBox="0 0 100 100"
      width={tamanho}
      height={tamanho}
      overflow="visible"
      aria-hidden
      focusable="false"
      // size-auto: dentro de um Button do kit, o `[&_svg]:size-4` que
      // padroniza ícone espremeria a mascote pra 16px (FAB mobile lia como
      // olhinhos). auto devolve o tamanho pro atributo `width`/`height`
      className={cn("size-auto", className)}
      // fill-box + %: a referência é a própria caixa do svg — o squash
      // ancora na base em QUALQUER tamanho (view-box no svg raiz media em
      // px do viewport e arrastava a criatura no clique)
      style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
      // bichinho: ser encarado cansa, ser cutucado irrita — nos contextos em
      // que o svg recebe ponteiro (vitrine, header, avatar, FAB)
      onPointerEnter={entrar}
      onPointerLeave={sair}
      onPointerDown={tocar}
      // achatamento no toque fica — é a criatura sendo apertada, não botão
      whileTap={reduzido ? undefined : { scaleX: 1.14, scaleY: 0.8 }}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={CORPO} />
        </clipPath>
        {/* volume: luz de cima e um tom mais fundo só na base. Pouco de
            propósito, pra seguir sendo o lima da marca */}
        <radialGradient id={`${clipId}-corpo`} cx="38%" cy="16%" r="96%">
          <stop offset="0" style={{ stopColor: "color-mix(in oklch, var(--brand-lime), white 22%)" }} />
          <stop offset="0.42" style={{ stopColor: "var(--brand-lime)" }} />
          <stop offset="0.76" style={{ stopColor: "color-mix(in oklch, var(--brand-lime), black 4%)" }} />
          <stop offset="1" style={{ stopColor: "color-mix(in oklch, var(--brand-lime), black 13%)" }} />
        </radialGradient>
        <radialGradient id={`${clipId}-iris`} cx="50%" cy="96%" r="80%">
          <stop offset="0" style={{ stopColor: "var(--brand-amarelo)" }} />
          <stop offset="0.34" style={{ stopColor: "var(--brand-amarelo)" }} stopOpacity={0.74} />
          <stop offset="0.72" style={{ stopColor: "var(--brand-amarelo)" }} stopOpacity={0.16} />
          <stop offset="1" style={{ stopColor: "var(--brand-amarelo)" }} stopOpacity={0} />
        </radialGradient>
      </defs>

      <motion.g style={{ rotate: tomba, transformBox: "view-box", transformOrigin: "50px 100px" }}>
        <motion.g
          initial={false}
          animate={corpo}
          transition={corpoT}
          style={{ transformBox: "view-box", transformOrigin: "50px 100px" }}
        >
          <g>
            <path d={CORPO} fill={`url(#${clipId}-corpo)`} />
            {([-1, 1] as const).map((lado) => (
              <motion.ellipse
                key={`bochecha-${lado}`}
                cx={50 + lado * 31.5}
                cy={70.5}
                rx={mini ? 6.2 : 6.6}
                ry={mini ? 3.6 : 3.7}
                fill="hsl(12 84% 68%)"
                initial={false}
                animate={{ opacity: pose.bochecha }}
                transition={{ opacity: { duration: 0.3, ease: EASE } }}
              />
            ))}
            {/* globos recortados pelo rosto; os cílios vêm depois, por cima
                e sem recorte, pra ponta passar da silhueta quando ela vira */}
            <g clipPath={`url(#${clipId})`}>{olhos("globo")}</g>
            {olhos("cilios")}
            {detalhe && (
              <motion.g style={{ x: bx, y: by }}>
                <g transform="translate(50 67.5)">
                  <BocaForma ativa={pose.boca === "sorriso"} transicao={transicao} escala={pose.bocaEscala}>
                    <path d="M-4.8 -1.4Q0 3.4 4.8 -1.4" fill="none" stroke={TINTA} strokeWidth={2.6} strokeLinecap="round" />
                  </BocaForma>
                  <BocaForma
                    ativa={pose.boca === "o"}
                    transicao={transicao}
                    escala={pose.bocaEscala}
                    x={pose.bocaX}
                  >
                    <ellipse cx={0} cy={0.4} rx={2.5} ry={2.3} fill={TINTA} />
                  </BocaForma>
                  <BocaForma ativa={pose.boca === "aberta"} transicao={transicao}>
                    <path d="M-6.6 -2Q0 -3 6.6 -2Q6.2 6.2 0 6.4Q-6.2 6.2 -6.6 -2Z" fill={TINTA} />
                    <path d="M-3.5 4.2Q0 1.4 3.5 4.2Q2 5.7 0 5.7Q-2 5.7 -3.5 4.2Z" fill="hsl(12 84% 68%)" />
                  </BocaForma>
                  <BocaForma ativa={pose.boca === "falando"} transicao={transicao}>
                    {/* tagarela: a boquinha abre e fecha em sílabas —
                        amplitude irregular pra não parecer metrônomo */}
                    <motion.ellipse
                      cx={0}
                      cy={0.6}
                      rx={2.9}
                      ry={2.7}
                      style={{ scaleY: tagarela, transformBox: "fill-box", transformOrigin: "center" }}
                      fill={TINTA}
                    />
                  </BocaForma>
                  <BocaForma ativa={pose.boca === "reta"} transicao={transicao}>
                    <path d="M-3 0.4H3" fill="none" stroke={TINTA} strokeWidth={2.6} strokeLinecap="round" />
                  </BocaForma>
                  <BocaForma ativa={pose.boca === "onda"} transicao={transicao}>
                    <path
                      d="M-4.6 0.8Q-2.3 -1.4 0 0.8T4.6 0.8"
                      fill="none"
                      stroke={TINTA}
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </BocaForma>
                  <BocaForma ativa={pose.boca === "triste"} transicao={transicao}>
                    <path d="M-3.8 1.6Q0 -1.4 3.8 1.6" fill="none" stroke={TINTA} strokeWidth={2.6} strokeLinecap="round" />
                  </BocaForma>
                </g>
              </motion.g>
            )}
          </g>

          {/* "zZ" do sono: dois zetas subindo alternados acima da
              cabeça — maior e menor, em contra-tempo. Serve o cochilo
              (afago longo) e o estado sonolento */}
          {detalhe && (humor === "cochilo" || efetivo === "sonolento") && (
            <>
              <motion.g
                initial={{ opacity: 0, x: 0, y: 0 }}
                animate={{ opacity: [0, 0.85, 0.85, 0], y: [0, -10, -22, -22], x: [0, 3, 6, 6] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut" }}
              >
                <path
                  d="M0 0L9 0L0 9L9 9"
                  transform="translate(78 -2)"
                  fill="none"
                  stroke="var(--foreground)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.g>
              <motion.g
                initial={{ opacity: 0, x: 0, y: 0 }}
                animate={{ opacity: [0, 0.7, 0.7, 0], y: [0, -8, -17, -17], x: [0, 2, 4, 4] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut", delay: 1.4 }}
              >
                <path
                  d="M0 0L6 0L0 6L6 6"
                  transform="translate(90 -6)"
                  fill="none"
                  stroke="var(--foreground)"
                  strokeWidth={2.1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.g>
            </>
          )}
        </motion.g>
      </motion.g>
    </motion.svg>
  );
}

/** `responsivo` (REALIZA-447) liga o modo por container: em vez de receber
 *  `tamanho` decidido por viewport/matchMedia, o blob mede o slot que o
 *  envolve via ResizeObserver (useMedida) e alimenta o detalhe/cílios com
 *  o px real. `className` passa a ser do
 *  wrapper medido — as classes de tamanho moram nele — e `tamanho` vira
 *  o fallback do primeiro frame/SSR. */
export function LizaBlob({
  responsivo,
  ...p
}: PropsDoBlob & { responsivo?: boolean }) {
  if (!responsivo) return <BlobSvg {...p} />;
  return <BlobResponsivo {...p} />;
}

function BlobResponsivo({ tamanho, className, ...p }: PropsDoBlob) {
  const { ref, px } = useMedida(tamanho);
  return (
    <span
      ref={ref}
      className={cn("inline-grid place-items-center", className)}
    >
      <BlobSvg {...p} tamanho={px} />
    </span>
  );
}

function BocaForma({
  ativa,
  transicao,
  escala = 1,
  x = 0,
  children,
}: {
  ativa: boolean;
  transicao: Transition;
  escala?: number;
  x?: number;
  children: ReactNode;
}) {
  return (
    <motion.g
      initial={false}
      animate={{ opacity: ativa ? 1 : 0, scale: ativa ? escala : escala * 0.6, x }}
      transition={{ default: transicao, opacity: FADE }}
    >
      {children}
    </motion.g>
  );
}
