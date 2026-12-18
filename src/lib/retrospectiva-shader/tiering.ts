// Decisão determinística de tier (T0/T1/T2) e backend (webgpu/webgl2/poster)
// da Retrospectiva. Puro TS (zero DOM) para rodar em SSR, Node e Vitest.

import { calcularP95 } from "@/lib/campanha/viewer-3d/tiering";
import type { RetroBackend, RetroNivel } from "./cena";

export { calcularP95 };

export type MotivoTierRetro =
  | "reduced_motion"
  | "override_poster"
  | "override_webgpu"
  | "override_webgl2"
  | "sem_gpu"
  | "save_data"
  | "rede_lenta"
  | "memoria_baixa"
  | "sonda_lenta"
  | "contexto_perdido"
  | "erro_gpu"
  | "webgpu_ativo"
  | "webgl2_fallback";

export interface SinaisDispositivoRetro {
  webgpuDisponivel: boolean;
  webgl2Disponivel: boolean;
  prefersReducedMotion?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  deviceMemoryGb?: number;
  hardwareConcurrency?: number;
  forcarBackend?: RetroBackend | "auto";
}

export interface DecisaoTierRetro {
  backend: RetroBackend;
  nivel: RetroNivel;
  dprMax: number;
  escalaResolucao: number;
  animar: boolean;
  motivo: MotivoTierRetro;
  mensagem: string;
}

const REDES_MUITO_LENTAS = new Set(["slow-2g", "2g"]);

function ehHardwareModesto(sinais: SinaisDispositivoRetro): boolean {
  const memoriaBaixa =
    typeof sinais.deviceMemoryGb === "number" && sinais.deviceMemoryGb < 4;
  const poucosNucleos =
    typeof sinais.hardwareConcurrency === "number" &&
    sinais.hardwareConcurrency <= 2;
  return memoriaBaixa || poucosNucleos;
}

export function decidirTierRetro(
  sinais: SinaisDispositivoRetro
): DecisaoTierRetro {
  const override = sinais.forcarBackend ?? "auto";
  const hardwareModesto = ehHardwareModesto(sinais);

  if (override === "poster") {
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "override_poster",
      mensagem: "Exibindo versão estática em papel algodão.",
    };
  }

  if (override === "webgpu") {
    if (sinais.webgpuDisponivel) {
      return {
        backend: "webgpu",
        nivel: hardwareModesto ? "T1" : "T2",
        dprMax: hardwareModesto ? 1.25 : 2,
        escalaResolucao: hardwareModesto ? 0.85 : 1,
        animar: !sinais.prefersReducedMotion,
        motivo: "override_webgpu",
        mensagem: "WebGPU nativo ativo.",
      };
    }
    if (sinais.webgl2Disponivel) {
      return {
        backend: "webgl2",
        nivel: hardwareModesto ? "T1" : "T2",
        dprMax: hardwareModesto ? 1.25 : 1.75,
        escalaResolucao: hardwareModesto ? 0.8 : 1,
        animar: !sinais.prefersReducedMotion,
        motivo: "webgl2_fallback",
        mensagem: "WebGPU indisponível; usando WebGL 2.",
      };
    }
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "sem_gpu",
      mensagem: "Sem suporte a aceleração gráfica; exibindo arte estática.",
    };
  }

  if (override === "webgl2") {
    if (sinais.webgl2Disponivel) {
      return {
        backend: "webgl2",
        nivel: hardwareModesto ? "T1" : "T2",
        dprMax: hardwareModesto ? 1.25 : 1.75,
        escalaResolucao: hardwareModesto ? 0.8 : 1,
        animar: !sinais.prefersReducedMotion,
        motivo: "override_webgl2",
        mensagem: "WebGL 2 ativo.",
      };
    }
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "sem_gpu",
      mensagem: "WebGL 2 indisponível; exibindo arte estática.",
    };
  }

  // Modo automático: reduz movimento primeiro para respeitar acessibilidade sem flicker
  if (sinais.prefersReducedMotion) {
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "reduced_motion",
      mensagem: "Movimento reduzido ativo.",
    };
  }

  if (sinais.saveData) {
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "save_data",
      mensagem: "Economia de dados ativa.",
    };
  }

  if (sinais.effectiveType && REDES_MUITO_LENTAS.has(sinais.effectiveType)) {
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "rede_lenta",
      mensagem: "Conexão lenta detectada.",
    };
  }

  if (!sinais.webgpuDisponivel && !sinais.webgl2Disponivel) {
    return {
      backend: "poster",
      nivel: "T0",
      dprMax: 1,
      escalaResolucao: 1,
      animar: false,
      motivo: "sem_gpu",
      mensagem: "Dispositivo sem WebGPU ou WebGL 2.",
    };
  }

  if (sinais.webgpuDisponivel) {
    return {
      backend: "webgpu",
      nivel: hardwareModesto ? "T1" : "T2",
      dprMax: hardwareModesto ? 1.25 : 2,
      escalaResolucao: hardwareModesto ? 0.85 : 1,
      animar: true,
      motivo: hardwareModesto ? "memoria_baixa" : "webgpu_ativo",
      mensagem: hardwareModesto
        ? "WebGPU ativo em modo econômico."
        : "WebGPU nativo ativo.",
    };
  }

  return {
    backend: "webgl2",
    nivel: hardwareModesto ? "T1" : "T2",
    dprMax: hardwareModesto ? 1.25 : 1.75,
    escalaResolucao: hardwareModesto ? 0.8 : 1,
    animar: true,
    motivo: hardwareModesto ? "memoria_baixa" : "webgl2_fallback",
    mensagem: hardwareModesto
      ? "WebGL 2 ativo em modo econômico."
      : "WebGL 2 ativo.",
  };
}

export interface ResultadoSondaRetro {
  nivelRecomendado: RetroNivel;
  cairParaPoster: boolean;
  dprMax: number;
  escalaResolucao: number;
}

/** Avalia p95 dos primeiros quadros renderizados e recomenda downgrade se necessário. */
export function avaliarSondaRetro(
  nivelAtual: RetroNivel,
  p95Ms: number
): ResultadoSondaRetro {
  if (nivelAtual === "T2" && p95Ms > 22) {
    return {
      nivelRecomendado: "T1",
      cairParaPoster: false,
      dprMax: 1.25,
      escalaResolucao: 0.78,
    };
  }
  if (nivelAtual === "T1" && p95Ms > 36) {
    return {
      nivelRecomendado: "T0",
      cairParaPoster: true,
      dprMax: 1,
      escalaResolucao: 0.65,
    };
  }
  return {
    nivelRecomendado: nivelAtual,
    cairParaPoster: false,
    dprMax: nivelAtual === "T2" ? 2 : 1.25,
    escalaResolucao: nivelAtual === "T2" ? 1 : 0.85,
  };
}
