// Decisão determinística de nível visual (T0 / T1 / T2) e presets da Vitrine 3D da Campanha 031.
// Mantido 100% puro (zero Three.js, zero DOM direto) para rodar em SSR, Node e Vitest.

export type NivelViewer3D = "T0" | "T1" | "T2";

export type OverrideViewer3D = "auto" | "imagem" | "3d";

export type KitTipo3D = "padrao" | "completo";

export type FocoKit3DId = "conjunto" | "caderneta" | "estojo" | "copo";

export type ModeloItem3D = "caderneta" | "estojo" | "copo";

export type MotivoTier3D =
  | "override_imagem"
  | "sem_webgl2"
  | "save_data"
  | "rede_lenta"
  | "memoria_baixa"
  | "sonda_lenta"
  | "contexto_perdido"
  | "erro_carga"
  | "completo"
  | "override_3d";

export interface SinaisDispositivo3D {
  webgl2Disponivel: boolean;
  saveData?: boolean;
  effectiveType?: string;
  deviceMemoryGb?: number;
  override?: OverrideViewer3D;
}

export interface DecisaoTier3D {
  nivel: NivelViewer3D;
  carregaAutomatico: boolean;
  motivo: MotivoTier3D;
  mensagemPessoa: string;
}

export interface FocoKitPreset {
  id: FocoKit3DId;
  rotulo: string;
  descricaoAcessivel: string;
  imagemPadrao: string;
  imagemCompleto: string;
  /** Limite mínimo de aproximação da câmera em metros (evita close-up excessivo). */
  minDistance: number;
  maxDistance: number;
  apenasKitCompleto?: boolean;
}

export const MODELO_3D_URLS = {
  caderneta: "/campanha-031/3d/cde78.glb",
  estojo: "/campanha-031/3d/cjk01-estojo.glb",
  canetas: "/campanha-031/3d/cjk01-canetas.glb",
  copo: "/campanha-031/3d/cpo86.glb",
} as const;

export const FOCOS_KIT_3D: readonly FocoKitPreset[] = [
  {
    id: "conjunto",
    rotulo: "Conjunto",
    descricaoAcessivel:
      "Vista geral dos itens do kit em superfície de estúdio.",
    imagemPadrao: "/campanha-031/kits/kit-padrao-hero.webp",
    imagemCompleto: "/campanha-031/kits/kit-completo-hero.webp",
    minDistance: 0.22,
    maxDistance: 0.78,
  },
  {
    id: "caderneta",
    rotulo: "Caderneta",
    descricaoAcessivel:
      "Caderneta capa dura em papel kraft com elástico verde e logo Realiza.vc.",
    imagemPadrao: "/campanha-031/kits/item-caderneta.webp",
    imagemCompleto: "/campanha-031/kits/item-caderneta.webp",
    minDistance: 0.2,
    maxDistance: 0.58,
  },
  {
    id: "estojo",
    rotulo: "Estojo e canetas",
    descricaoAcessivel:
      "Estojo kraft com duas canetas de acabamento verde em vista superior.",
    imagemPadrao: "/campanha-031/kits/item-estojo.webp",
    imagemCompleto: "/campanha-031/kits/item-estojo.webp",
    minDistance: 0.24,
    maxDistance: 0.58,
  },
  {
    id: "copo",
    rotulo: "Copo 350 ml",
    descricaoAcessivel:
      "Copo de 350 ml em fibra de bambu bege com tampa rosqueável e alça.",
    imagemPadrao: "/campanha-031/kits/item-copo.webp",
    imagemCompleto: "/campanha-031/kits/item-copo.webp",
    minDistance: 0.22,
    maxDistance: 0.62,
    apenasKitCompleto: true,
  },
] as const;

export function focosParaKit(kit: KitTipo3D): readonly FocoKitPreset[] {
  if (kit === "completo") return FOCOS_KIT_3D;
  return FOCOS_KIT_3D.filter((f) => !f.apenasKitCompleto);
}

export function normalizarFocoParaKit(
  kit: KitTipo3D,
  foco: FocoKit3DId
): FocoKit3DId {
  if (kit === "padrao" && foco === "copo") return "conjunto";
  return foco;
}

export function presetDoFoco(
  kit: KitTipo3D,
  foco: FocoKit3DId
): FocoKitPreset {
  const focoSeguro = normalizarFocoParaKit(kit, foco);
  return (
    FOCOS_KIT_3D.find((f) => f.id === focoSeguro) ?? FOCOS_KIT_3D[0]
  );
}

export function imagemStaticaDoFoco(
  kit: KitTipo3D,
  foco: FocoKit3DId
): string {
  const preset = presetDoFoco(kit, foco);
  return kit === "completo" ? preset.imagemCompleto : preset.imagemPadrao;
}

export type AlvoRender3D =
  | { modo: "imagem" }
  | { modo: "unico"; modelo: ModeloItem3D; url: string }
  | { modo: "conjunto"; kit: KitTipo3D };

/** Decide qual estratégia 3D carregar conforme tier e foco:
 *  - T0: sempre imagem estática (0 MB VRAM).
 *  - T1: foto na vista Conjunto; ao focar 1 item, carrega apenas 1 GLB por vez.
 *  - T2: composição completa do kit em estúdio com foco suave de câmera. */
export function resolverAlvo3D(
  nivel: NivelViewer3D,
  kit: KitTipo3D,
  foco: FocoKit3DId
): AlvoRender3D {
  if (nivel === "T0") {
    return { modo: "imagem" };
  }

  const focoSeguro = normalizarFocoParaKit(kit, foco);

  if (nivel === "T1") {
    if (focoSeguro === "conjunto") {
      return { modo: "imagem" };
    }
    if (focoSeguro === "caderneta") {
      return {
        modo: "unico",
        modelo: "caderneta",
        url: MODELO_3D_URLS.caderneta,
      };
    }
    if (focoSeguro === "estojo") {
      return {
        modo: "unico",
        modelo: "estojo",
        url: MODELO_3D_URLS.estojo,
      };
    }
    return {
      modo: "unico",
      modelo: "copo",
      url: MODELO_3D_URLS.copo,
    };
  }

  return { modo: "conjunto", kit };
}

const REDES_MUITO_LENTAS = new Set(["slow-2g", "2g"]);

export function decidirTier3D(sinais: SinaisDispositivo3D): DecisaoTier3D {
  const override = sinais.override ?? "auto";

  // Falha de API nunca pode ser forçada por override
  if (!sinais.webgl2Disponivel) {
    return {
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "sem_webgl2",
      mensagemPessoa: "Neste aparelho a visualização fica em fotos de estúdio.",
    };
  }

  if (override === "imagem") {
    return {
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "override_imagem",
      mensagemPessoa: "Exibindo fotos de estúdio do kit.",
    };
  }

  if (override === "3d") {
    const memoriaBaixa =
      typeof sinais.deviceMemoryGb === "number" && sinais.deviceMemoryGb < 4;
    return {
      nivel: memoriaBaixa ? "T1" : "T2",
      carregaAutomatico: true,
      motivo: "override_3d",
      mensagemPessoa: memoriaBaixa
        ? "Visualização 3D leve ativa por item."
        : "Visualização 3D interativa ativa.",
    };
  }

  if (sinais.saveData) {
    return {
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "save_data",
      mensagemPessoa: "Economia de dados ativa: exibindo fotos do kit.",
    };
  }

  if (sinais.effectiveType && REDES_MUITO_LENTAS.has(sinais.effectiveType)) {
    return {
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "rede_lenta",
      mensagemPessoa: "Conexão lenta: fotos prontas agora, 3D opcional.",
    };
  }

  if (typeof sinais.deviceMemoryGb === "number" && sinais.deviceMemoryGb < 4) {
    return {
      nivel: "T1",
      carregaAutomatico: true,
      motivo: "memoria_baixa",
      mensagemPessoa: "Modo leve: escolha um item abaixo para girar em 3D.",
    };
  }

  return {
    nivel: "T2",
    carregaAutomatico: true,
    motivo: "completo",
    mensagemPessoa: "Arraste para girar ou use as setas do teclado.",
  };
}

export interface ResultadoSondaQuadros {
  nivelRecomendado: NivelViewer3D;
  sugerirImagem: boolean;
  reduzirDpr: boolean;
}

/** Avalia o p95 de tempo de quadro durante os primeiros ~60 quadros interativos. */
export function avaliarSondaQuadros(
  nivelAtual: NivelViewer3D,
  p95Ms: number
): ResultadoSondaQuadros {
  if (nivelAtual === "T2" && p95Ms > 20) {
    return {
      nivelRecomendado: "T1",
      sugerirImagem: false,
      reduzirDpr: true,
    };
  }
  if (nivelAtual === "T1" && p95Ms > 33) {
    return {
      nivelRecomendado: "T1",
      sugerirImagem: true,
      reduzirDpr: true,
    };
  }
  return {
    nivelRecomendado: nivelAtual,
    sugerirImagem: false,
    reduzirDpr: false,
  };
}

export function calcularP95(amostras: readonly number[]): number {
  if (amostras.length === 0) return 0;
  const ordenadas = [...amostras].sort((a, b) => a - b);
  const idx = Math.min(
    ordenadas.length - 1,
    Math.floor(ordenadas.length * 0.95)
  );
  return ordenadas[idx];
}

export function formatarTamanhoKb(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  const kb = Math.round(bytes / 1024);
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}
