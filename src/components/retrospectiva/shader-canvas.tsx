"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import type { RetroBackend, RetroCenaConfig, RetroNivel } from "@/lib/retrospectiva-shader/cena";
import {
  detectarBackendsRetro,
  montarMotorRetro,
  type InstanciaRetroShader,
} from "@/lib/retrospectiva-shader/engine";
import { decidirTierRetro } from "@/lib/retrospectiva-shader/tiering";
import { cn } from "@/lib/utils";
import { useMovimentoReduzido } from "./use-movimento-reduzido";

export interface RetroShaderCanvasProps {
  cena: RetroCenaConfig;
  /** Progresso contínuo (0..3) para morphing fluido do shader durante swipe vertical */
  progressoCena?: number;
  ponteiro?: { x: number; y: number };
  deslocamento?: number;
  forcarBackend?: RetroBackend | "auto";
  ativo?: boolean;
  onStatus?: (status: { backend: RetroBackend; nivel: RetroNivel; motivo: string }) => void;
  className?: string;
  tempoFixo?: number | null;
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

function PosterAlgodaoSvg({
  cena,
}: {
  cena: RetroCenaConfig;
}): ReactElement {
  const uid = useId().replace(/:/g, "");
  const gradSplitId = `retro-split-${uid}`;
  const gradYellowId = `retro-yellow-${uid}`;
  const patternGraoId = `retro-grao-${uid}`;

  const corLima = rgbCss(cena.corLima);
  const corAmarelo = rgbCss(cena.corAmarelo);
  const mostrarRecorte = cena.cenaIndex === 1 || cena.cenaIndex === 3;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 1200"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
    >
      <defs>
        {/* Dois terços verde-petróleo calmo + faixa estreita de mistura + um terço lima */}
        <linearGradient id={gradSplitId} x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#0E2326" />
          <stop offset="60%" stopColor="#16353A" />
          <stop offset="72%" stopColor={corLima} stopOpacity={cena.comecando ? "0.78" : "0.9"} />
          <stop offset="100%" stopColor="#7EA52D" />
        </linearGradient>

        <linearGradient id={gradYellowId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={corAmarelo} stopOpacity="0" />
          <stop offset="62%" stopColor={corAmarelo} stopOpacity="0" />
          <stop offset="82%" stopColor={corAmarelo} stopOpacity={mostrarRecorte ? "0.72" : "0.24"} />
          <stop offset="100%" stopColor={corAmarelo} stopOpacity={mostrarRecorte ? "0.9" : "0.32"} />
        </linearGradient>

        <pattern
          id={patternGraoId}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="3" r="0.55" fill="#F5F3EA" fillOpacity="0.025" />
          <circle cx="7" cy="7" r="0.5" fill="#081214" fillOpacity="0.05" />
        </pattern>
      </defs>

      <rect width="800" height="1200" fill={`url(#${gradSplitId})`} />
      <rect width="800" height="1200" fill={`url(#${gradYellowId})`} />
      <rect width="800" height="1200" fill={`url(#${patternGraoId})`} />
    </svg>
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
  onInstancia,
}: RetroShaderCanvasProps): ReactElement {
  const hidratado = useHidratado();
  const reducedMotion = useMovimentoReduzido();
  const [recuperarComWebGL, setRecuperarComWebGL] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const instanciaRef = useRef<InstanciaRetroShader | null>(null);
  const cenaRef = useRef(cena);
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
  const papelMovel = ativo && forcarBackend === "auto" && tempoFixo === null &&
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
      <PosterAlgodaoSvg cena={cena} />
      {backend !== "poster" && (
        <canvas
          key={chaveBoot}
          ref={canvasRef}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300",
            mostrarCanvas ? "opacity-100" : "opacity-0"
          )}
        />
      )}
    </div>
  );
}
