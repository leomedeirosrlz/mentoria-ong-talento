"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type CSSProperties,
} from "react";
import type { RetroBackend, RetroCenaConfig, RetroNivel } from "@/lib/retrospectiva-shader/cena";
import {
  detectarBackendsRetro,
  montarMotorRetro,
  type InstanciaRetroShader,
} from "@/lib/retrospectiva-shader/engine";
import { decidirTierRetro } from "@/lib/retrospectiva-shader/tiering";
import { AnimatePresence, motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { transformarPapel } from "@/lib/retrospectiva-shader/formacao";
import { MATRIZES } from "@/lib/retrospectiva-shader/matrizes";
import { cn } from "@/lib/utils";
import { useMovimentoReduzido } from "./use-movimento-reduzido";

export interface RetroShaderCanvasProps {
  cena: RetroCenaConfig;
  /** Posição contínua entre duas chapas consecutivas para morphing fluido do shader durante swipe vertical */
  progressoCena?: number;
  ponteiro?: { x: number; y: number };
  deslocamento?: number;
  forcarBackend?: RetroBackend | "auto";
  ativo?: boolean;
  onStatus?: (status: { backend: RetroBackend; nivel: RetroNivel; motivo: string }) => void;
  className?: string;
  tempoFixo?: number | null;
  tempoDaCena?: MotionValue<number>;
  onInstancia?: (instancia: InstanciaRetroShader | null) => void;
}

interface NavigatorNetInfo {
  saveData?: boolean;
  effectiveType?: string;
}

const noopSubscribe = () => () => {};

function useHidratado(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

function rgbCss(cor: [number, number, number]): string {
  const r = Math.round(Math.min(1, Math.max(0, cor[0])) * 255);
  const g = Math.round(Math.min(1, Math.max(0, cor[1])) * 255);
  const b = Math.round(Math.min(1, Math.max(0, cor[2])) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function lerSinaisNavegador(): {
  saveData: boolean;
  effectiveType?: string;
  deviceMemoryGb?: number;
  hardwareConcurrency?: number;
} {
  if (typeof navigator === "undefined") {
    return { saveData: false };
  }
  const nav = navigator as Navigator & {
    connection?: NavigatorNetInfo;
    deviceMemory?: number;
  };
  return {
    saveData: Boolean(nav.connection?.saveData),
    effectiveType: nav.connection?.effectiveType,
    deviceMemoryGb:
      typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === "number"
        ? nav.hardwareConcurrency
        : undefined,
  };
}

function PosterVidro({ cena, animar, tempo }: {
  cena: RetroCenaConfig; animar: boolean; tempo?: MotionValue<number>;
}): ReactElement {
  const repouso = useMotionValue(Infinity);
  const relogio = tempo ?? repouso;
  const formaBanho = useTransform(relogio, ms => transformarPapel(cena.id, ms, false));
  const formaLuz = useTransform(relogio, ms => transformarPapel(cena.id, ms, true));
  const id = useId().replace(/:/g, "");
  const chapa = MATRIZES[cena.id];
  const banho = rgbCss(cena.corLima);
  const luz = rgbCss(cena.corAmarelo);
  const [x, y, angulo, escala] = chapa.movimento;
  return (
    <motion.svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"
      initial={{ opacity: animar ? 0 : 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: animar ? 0.58 : 0 }}
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      style={{
        "--retro-dx": `${x * 100}%`, "--retro-dy": `${y * 100}%`,
        "--retro-giro": `${angulo * 57.3}deg`, "--retro-escala": 1 + escala,
        transformOrigin: `${chapa.pivo[0] * 100}% ${chapa.pivo[1] * 100}%`,
      } as CSSProperties}>
      <defs>
        <radialGradient id={id + "-miolo"}>
          <stop offset=".18" stopColor={rgbCss(cena.corProfundidade)} stopOpacity=".76" />
          <stop offset=".85" stopColor={rgbCss(cena.corProfundidade)} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "-banho"} x2="1" y2=".6" gradientUnits="objectBoundingBox">
          <stop stopColor={banho} /><stop offset=".60" stopColor={banho} stopOpacity=".46" /><stop offset="1" stopColor={banho} />
        </linearGradient>
        <filter id={id + "-fosco"} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.8" /></filter>
        <filter id={id + "-fio"} x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation=".63" /></filter>
      </defs>
      <rect width="100" height="100" fill={rgbCss(cena.corProfundidade)} />
      <g fillRule="evenodd" style={{ transformOrigin: "inherit" }}>
        <motion.g style={{ transform: formaBanho, transformBox: "view-box", transformOrigin: "50% 50%" }}>
        <path d={chapa.banho} fill={`url(#${id}-banho)`} filter={`url(#${id}-fosco)`} />
        <path d={chapa.banho} fill={banho} opacity=".19" />
        </motion.g>
        <motion.g style={{ transform: formaLuz, transformBox: "view-box", transformOrigin: "50% 50%" }}>
        <path d={chapa.luz} fill={luz} opacity=".85" filter={`url(#${id}-fio)`} />
        </motion.g>
      </g>
      <rect data-retro-miolo width="100" height="100" fill={`url(#${id}-miolo)`} />
    </motion.svg>
  );
}

export function RetroShaderCanvas({
  cena,
  progressoCena,
  ponteiro,
  deslocamento = 0,
  forcarBackend = "auto",
  ativo = true,
  onStatus,
  className,
  tempoFixo = null,
  tempoDaCena,
  onInstancia,
}: RetroShaderCanvasProps): ReactElement {
  const hidratado = useHidratado();
  const reducedMotion = useMovimentoReduzido();
  const [recuperarComWebGL, setRecuperarComWebGL] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instanciaRef = useRef<InstanciaRetroShader | null>(null);
  const cenaRef = useRef(cena);
  const relogioRef = useRef(tempoDaCena);
  useEffect(() => { relogioRef.current = tempoDaCena; }, [tempoDaCena]);
  const onStatusRef = useRef(onStatus);
  const onInstanciaRef = useRef(onInstancia);
  const ativoRef = useRef(ativo);
  const tempoFixoRef = useRef(tempoFixo);

  useEffect(() => {
    cenaRef.current = cena;
  }, [cena]);

  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);

  useEffect(() => {
    onInstanciaRef.current = onInstancia;
  }, [onInstancia]);

  useEffect(() => {
    ativoRef.current = ativo;
  }, [ativo]);

  useEffect(() => {
    tempoFixoRef.current = tempoFixo;
  }, [tempoFixo]);

  const decisao = useMemo(() => {
    if (!hidratado) {
      return decidirTierRetro({
        webgpuDisponivel: false,
        webgl2Disponivel: false,
        forcarBackend: "poster",
      });
    }
    const backends = detectarBackendsRetro();
    const sinais = lerSinaisNavegador();
    return decidirTierRetro({
      webgpuDisponivel: backends.webgpu && !(recuperarComWebGL && forcarBackend === "auto"),
      webgl2Disponivel: backends.webgl2,
      prefersReducedMotion: reducedMotion,
      saveData: sinais.saveData,
      effectiveType: sinais.effectiveType,
      deviceMemoryGb: sinais.deviceMemoryGb,
      hardwareConcurrency: sinais.hardwareConcurrency,
      forcarBackend,
    });
  }, [hidratado, reducedMotion, forcarBackend, recuperarComWebGL]);

  const chaveBoot = `${hidratado}:${decisao.backend}:${forcarBackend}:${recuperarComWebGL}`;

  const [estadoMotor, setEstadoMotor] = useState<{
    chave: string;
    backend: RetroBackend;
    nivel: RetroNivel;
    motivo: string;
    primeiroQuadro: boolean;
  } | null>(null);

  const chavePoster = !hidratado || decisao.backend === "poster";

  useEffect(() => {
    if (chavePoster) {
      onStatusRef.current?.({
        backend: "poster",
        nivel: "T0",
        motivo: hidratado ? decisao.motivo : "override_poster",
      });
      onInstanciaRef.current?.(null);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelado = false;
    let instanciaLocal: InstanciaRetroShader | null = null;
    const abortController = new AbortController();

    void montarMotorRetro(canvas, {
      cena: cenaRef.current,
      decisaoInicial: decisao,
      forcarBackend,
      ativoInicial: ativoRef.current,
      tempoFixoInicial: tempoFixoRef.current,
      lerTempoDaCena: () => relogioRef.current?.get(),
      signal: abortController.signal,
      onStatus(status) {
        if (cancelado) return;
        if (
          forcarBackend === "auto" && !recuperarComWebGL &&
          status.backend === "poster" &&
          (status.motivo === "erro_gpu" || status.motivo === "contexto_perdido")
        ) {
          // Um canvas perdido ou já associado a WebGPU pode recusar um novo contexto.
          setRecuperarComWebGL(true);
          return;
        }
        setEstadoMotor((prev) => ({
          chave: chaveBoot,
          backend: status.backend,
          nivel: status.nivel,
          motivo: status.motivo,
          primeiroQuadro:
            prev && prev.chave === chaveBoot ? prev.primeiroQuadro : false,
        }));
        onStatusRef.current?.(status);
      },
      onFirstFrame() {
        if (cancelado) return;
        setEstadoMotor((prev) => ({
          chave: chaveBoot,
          backend: prev?.chave === chaveBoot ? prev.backend : decisao.backend,
          nivel: prev?.chave === chaveBoot ? prev.nivel : decisao.nivel,
          motivo: prev?.chave === chaveBoot ? prev.motivo : decisao.motivo,
          primeiroQuadro: true,
        }));
      },
    }).then((inst) => {
      if (cancelado) {
        inst.dispose();
        return;
      }
      instanciaLocal = inst;
      instanciaRef.current = inst;
      inst.atualizarCena(cenaRef.current);
      inst.definirAtivo(ativoRef.current);
      onInstanciaRef.current?.(inst);
    });

    return () => {
      cancelado = true;
      abortController.abort();
      instanciaRef.current = null;
      instanciaLocal?.dispose();
      onInstanciaRef.current?.(null);
    };
  }, [chaveBoot, chavePoster, decisao, forcarBackend, hidratado, recuperarComWebGL]);

  useEffect(() => {
    instanciaRef.current?.atualizarCena(cena);
  }, [cena]);

  useEffect(() => {
    if (typeof progressoCena === "number") {
      instanciaRef.current?.atualizarProgressoCena(progressoCena);
    }
  }, [progressoCena]);

  useEffect(() => {
    if (!ponteiro) return;
    instanciaRef.current?.atualizarPonteiro(ponteiro.x, ponteiro.y);
  }, [ponteiro]);

  useEffect(() => {
    instanciaRef.current?.atualizarDeslocamento(deslocamento);
  }, [deslocamento]);

  useEffect(() => {
    instanciaRef.current?.definirAtivo(ativo);
  }, [ativo]);

  useEffect(() => {
    instanciaRef.current?.definirTempoFixo(tempoFixo);
  }, [tempoFixo]);

  const statusAtual =
    estadoMotor && estadoMotor.chave === chaveBoot ? estadoMotor : null;
  const backend = chavePoster ? "poster" : (statusAtual?.backend ?? decisao.backend);
  const motivo = statusAtual?.motivo ?? decisao.motivo;
  const mostrarCanvas = backend !== "poster" && Boolean(statusAtual?.primeiroQuadro);
  const [canvasOpaco, setCanvasOpaco] = useState<string | null>(null);
  useEffect(() => {
    if (!mostrarCanvas) return;
    const timer = window.setTimeout(() => setCanvasOpaco(chaveBoot), 340);
    return () => window.clearTimeout(timer);
  }, [mostrarCanvas, chaveBoot]);
  const papelMovel = forcarBackend === "auto" && tempoFixo === null &&
    !reducedMotion && backend === "poster" &&
    ["sem_gpu", "erro_gpu", "contexto_perdido", "sonda_lenta", "rede_lenta"].includes(motivo);

  return (
    <div
      className={cn(
        "relative isolate overflow-hidden bg-[#151613]",
        className
      )}
      data-retro-backend={backend}
      data-retro-motivo={motivo}
      data-retro-papel-movel={papelMovel || undefined}
      data-retro-nivel={
        chavePoster ? "T0" : (statusAtual?.nivel ?? decisao.nivel)
      }
    >
      {(!mostrarCanvas || canvasOpaco !== chaveBoot) && <AnimatePresence initial={false}>
        <PosterVidro key={cena.id} cena={cena} animar={papelMovel} tempo={motivo === "save_data" ? undefined : tempoDaCena} />
      </AnimatePresence>}
      {backend !== "poster" && (
        <canvas
          key={chaveBoot}
          ref={canvasRef}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300 motion-reduce:transition-none",
            mostrarCanvas ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </div>
  );
}
