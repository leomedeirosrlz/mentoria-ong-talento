"use client";

// Vitrine interativa dos kits da Campanha 031 (SSR WebP imediato + Three.js lazy client-only).
//
// GATE DE LICENÇA COMERCIAL TRIPO:
// Os modelos .glb carregados dinamicamente em /campanha-031/3d/ foram gerados via Tripo Studio
// e exigem confirmação de plano comercial antes do deploy em produção; o modo foto (T0) funciona
// de forma independente em todos os navegadores.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Cube,
  House,
  Image as ImageIcon,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  decidirTier3D,
  focosParaKit,
  imagemStaticaDoFoco,
  normalizarFocoParaKit,
  presetDoFoco,
  resolverAlvo3D,
  type DecisaoTier3D,
  type FocoKit3DId,
  type OverrideViewer3D,
} from "@/lib/campanha/viewer-3d/tiering";
import type {
  InstanciaKitViewer3D,
  ModoCenaKit3D,
} from "@/lib/campanha/viewer-3d/viewer-engine";
import { cn } from "@/lib/utils";
import { trackCampanha } from "./telemetria";

export type VitrineKit3DProps = {
  demo?: "persona" | "previa";
  kit: "padrao" | "completo";
  titulo?: string;
  ocultarTitulo?: boolean;
  emProgresso?: boolean;
  className?: string;
};

interface NavigatorNetInfo {
  saveData?: boolean;
  effectiveType?: string;
}

function detectarWebGL2(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function lerSinaisNavegador(): {
  saveData: boolean;
  effectiveType?: string;
  deviceMemoryGb?: number;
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
  };
}

const noopSubscribe = () => () => {};

function useHidratado(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

export function VitrineKit3D({
  demo,
  kit,
  titulo,
  ocultarTitulo = false,
  emProgresso = false,
  className,
}: VitrineKit3DProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<InstanciaKitViewer3D | null>(null);
  const hidratado = useHidratado();

  const [foco, setFoco] = useState<FocoKit3DId | null>(null);
  const [overrideUsuario, setOverrideUsuario] =
    useState<OverrideViewer3D>(demo ? "3d" : "auto");
  const [downgradeParaT1, setDowngradeParaT1] = useState(false);
  const [fallbackMensagem, setFallbackMensagem] = useState<string | null>(null);
  const [carregando3D, setCarregando3D] = useState(false);
  const [prontoPrimeiroQuadro, setProntoPrimeiroQuadro] = useState(false);
  const [anuncioVivo, setAnuncioVivo] = useState("");

  const webgl2Disponivel = useMemo(
    () => (hidratado ? detectarWebGL2() : false),
    [hidratado]
  );

  const decisao: DecisaoTier3D = useMemo(() => {
    if (!hidratado) {
      return {
        nivel: "T0",
        carregaAutomatico: false,
        motivo: "override_imagem",
        mensagemPessoa: "Fotos de estúdio do kit.",
      };
    }
    const net = lerSinaisNavegador();
    return decidirTier3D({
      webgl2Disponivel,
      saveData: net.saveData,
      effectiveType: net.effectiveType,
      deviceMemoryGb: net.deviceMemoryGb,
      override: overrideUsuario,
    });
  }, [hidratado, webgl2Disponivel, overrideUsuario]);

  const nivelEfetivo = useMemo(() => {
    if (fallbackMensagem !== null) return "T0" as const;
    if (downgradeParaT1 && decisao.nivel === "T2") return "T1" as const;
    return decisao.nivel;
  }, [fallbackMensagem, downgradeParaT1, decisao.nivel]);

  // Em aparelhos leves o conjunto é só uma foto; a demo começa por um item 3D.
  const focoEfetivo = normalizarFocoParaKit(kit, foco ?? (demo && nivelEfetivo === "T1" ? "caderneta" : "conjunto"));
  const focos = useMemo(() => focosParaKit(kit), [kit]);
  const presetAtual = presetDoFoco(kit, focoEfetivo);
  const posterAtual = imagemStaticaDoFoco(kit, focoEfetivo);

  const alvo3D = useMemo(
    () => resolverAlvo3D(nivelEfetivo, kit, focoEfetivo),
    [nivelEfetivo, kit, focoEfetivo]
  );

  // telemetria de fallback já na decisão inicial (sem webgl2, saveData,
  // rede lenta ou escolha manual) — uma emissão por cena, nunca por render
  const fallbackEmitidoRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hidratado || nivelEfetivo !== "T0") return;
    const chaveCena = `${kit}:${focoEfetivo}`;
    if (fallbackEmitidoRef.current === chaveCena) return;
    fallbackEmitidoRef.current = chaveCena;
    const motivo =
      (decisao as { motivo?: string }).motivo ??
      (webgl2Disponivel === false ? "sem_webgl2" : "modo_imagem");
    trackCampanha("campanha_3d_fallback", { kit, motivo });
  }, [hidratado, nivelEfetivo, decisao, kit, focoEfetivo, webgl2Disponivel]);

  const alvoModo = alvo3D.modo;
  const alvoModelo = alvo3D.modo === "unico" ? alvo3D.modelo : null;
  const alvoUrl = alvo3D.modo === "unico" ? alvo3D.url : null;
  const alvoKit = alvo3D.modo === "conjunto" ? alvo3D.kit : null;

  const cenaKey =
    alvoModo === "imagem"
      ? "imagem"
      : alvoModo === "unico"
        ? `unico:${alvoModelo}:${alvoUrl}`
        : `conjunto:${alvoKit}`;

  const cenaMount: ModoCenaKit3D | null = useMemo(() => {
    if (alvoModo === "unico" && alvoModelo && alvoUrl) {
      return { tipo: "unico", modelo: alvoModelo, url: alvoUrl };
    }
    if (alvoModo === "conjunto" && alvoKit) {
      return { tipo: "conjunto", kit: alvoKit };
    }
    return null;
  }, [alvoModo, alvoModelo, alvoUrl, alvoKit]);

  const focoInicialRef = useRef<FocoKit3DId>(focoEfetivo);
  useEffect(() => {
    focoInicialRef.current = focoEfetivo;
  }, [focoEfetivo]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!hidratado || !cenaMount || nivelEfetivo === "T0" || !canvas) {
      setCarregando3D(false);
      setProntoPrimeiroQuadro(false);
      return;
    }

    let cancelado = false;
    setCarregando3D(true);
    setProntoPrimeiroQuadro(false);

    const nivelMontagem = nivelEfetivo;
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let instanciaLocal: InstanciaKitViewer3D | null = null;

    import("@/lib/campanha/viewer-3d/viewer-engine")
      .then(({ mountKitViewer }) => {
        if (cancelado) return null;
        return mountKitViewer(canvas, {
          previaPublica: demo === "previa",
          cena: cenaMount,
          kit,
          nivelInicial: nivelMontagem,
          focoInicial: focoInicialRef.current,
          reducedMotion,
          onFirstFrame() {
            if (cancelado) return;
            setCarregando3D(false);
            setProntoPrimeiroQuadro(true);
            setAnuncioVivo("Visualização 3D interativa pronta.");
            trackCampanha("campanha_3d_carregado", { kit, nivel: nivelMontagem });
          },
          onTierDowngrade(novoNivel) {
            if (cancelado) return;
            if (novoNivel === "T1") {
              setDowngradeParaT1(true);
              setAnuncioVivo("Qualidade ajustada para modo leve.");
            }
          },
          onWebpUnsupported() {
            if (cancelado) return;
            trackCampanha("campanha_3d_fallback", { kit, motivo: "webp_nao_suportado" });
            setFallbackMensagem("Exibindo fotos do kit.");
            setCarregando3D(false);
            setProntoPrimeiroQuadro(false);
            setAnuncioVivo("Exibindo fotos do kit.");
          },
          onContextLost() {
            if (cancelado) return;
            trackCampanha("campanha_3d_fallback", { kit, motivo: "contexto_perdido" });
            setFallbackMensagem("Exibindo fotos do kit.");
            setCarregando3D(false);
            setProntoPrimeiroQuadro(false);
            setAnuncioVivo("Exibindo fotos do kit.");
          },
          onError() {
            if (cancelado) return;
            trackCampanha("campanha_3d_fallback", { kit, motivo: "erro_viewer" });
            setFallbackMensagem("Exibindo fotos do kit.");
            setCarregando3D(false);
            setProntoPrimeiroQuadro(false);
            setAnuncioVivo("Exibindo fotos do kit.");
          },
        });
      })
      .then((inst) => {
        if (!inst) return;
        if (cancelado) {
          inst.dispose();
          return;
        }
        instanciaLocal = inst;
        viewerRef.current = inst;
      })
      .catch(() => {
        if (cancelado) return;
        trackCampanha("campanha_3d_fallback", { kit, motivo: "erro_import" });
        setFallbackMensagem("Exibindo fotos do kit.");
        setCarregando3D(false);
        setProntoPrimeiroQuadro(false);
        setAnuncioVivo("Exibindo fotos do kit.");
      });

    return () => {
      cancelado = true;
      const atual = instanciaLocal ?? viewerRef.current;
      if (atual) {
        atual.dispose();
        if (viewerRef.current === atual) {
          viewerRef.current = null;
        }
      }
      setProntoPrimeiroQuadro(false);
      setCarregando3D(false);
    };
  }, [demo, hidratado, kit, cenaKey, cenaMount, nivelEfetivo]);

  useEffect(() => {
    if (alvoModo === "conjunto" && prontoPrimeiroQuadro) {
      viewerRef.current?.irParaFoco(focoEfetivo);
    }
  }, [alvoModo, focoEfetivo, prontoPrimeiroQuadro]);

  const selecionarFoco = useCallback(
    (id: FocoKit3DId) => {
      const normalizado = normalizarFocoParaKit(kit, id);
      setFoco(normalizado);
      const preset = presetDoFoco(kit, normalizado);
      setAnuncioVivo(`${preset.rotulo}: ${preset.descricaoAcessivel}`);
    },
    [kit]
  );

  const alternarFotoOu3D = useCallback(() => {
    if (nivelEfetivo === "T0") {
      setFallbackMensagem(null);
      setOverrideUsuario("3d");
      return;
    }
    setOverrideUsuario("imagem");
  }, [nivelEfetivo]);

  const onStageKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!viewerRef.current || !prontoPrimeiroQuadro) return;
    const passoAngulo = (15 * Math.PI) / 180;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      viewerRef.current.girarPasso(-passoAngulo);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      viewerRef.current.girarPasso(passoAngulo);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      viewerRef.current.aproximarPasso(0.04);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      viewerRef.current.aproximarPasso(-0.04);
    } else if (e.key === "0") {
      e.preventDefault();
      selecionarFoco("conjunto");
      viewerRef.current.irParaFoco("conjunto");
    }
  };

  const tituloExibido =
    titulo ?? (kit === "completo" ? "Kit completo" : "Kit padrão");
  const emModo3DAtivo = alvo3D.modo !== "imagem" && prontoPrimeiroQuadro;
  const mostrarToggle3D = !hidratado || webgl2Disponivel;
  const mostrarCabecalho = !ocultarTitulo || emProgresso || mostrarToggle3D;
  const rotuloLegendaStage = carregando3D
    ? "Carregando vista em 3D..."
    : emModo3DAtivo
      ? "Arraste para girar · Scroll para zoom"
      : fallbackMensagem ??
        (overrideUsuario === "imagem" ? "Foto do kit" : decisao.mensagemPessoa);

  return (
    <figure
      data-vitrine-kit={kit}
      data-nivel={nivelEfetivo}
      className={cn(
        "overflow-hidden rounded-2xl bg-card p-3 shadow-[var(--shadow-border)] sm:p-4",
        className
      )}
    >
      {mostrarCabecalho && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2",
            !ocultarTitulo || emProgresso ? "justify-between" : "justify-end"
          )}
        >
          {(!ocultarTitulo || emProgresso) && (
            <div className="flex min-w-0 items-center gap-2">
              {!ocultarTitulo && (
                <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {tituloExibido}
                </span>
              )}
              {emProgresso && (
                <Badge variant="outline" className="text-muted-foreground">
                  Em andamento
                </Badge>
              )}
            </div>
          )}

          {mostrarToggle3D && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={alternarFotoOu3D}
              aria-pressed={nivelEfetivo !== "T0"}
              className="min-h-11 sm:min-h-8"
            >
              {nivelEfetivo === "T0" ? (
                <>
                  <Cube size={15} aria-hidden />
                  Ver em 3D
                </>
              ) : (
                <>
                  <ImageIcon size={15} aria-hidden />
                  Ver foto
                </>
              )}
            </Button>
          )}
        </div>
      )}

      <div
        role="region"
        tabIndex={0}
        aria-label={`Vitrine do ${tituloExibido}: ${presetAtual.descricaoAcessivel}`}
        onKeyDown={onStageKeyDown}
        className={cn(
          "relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted/40 ring-1 ring-inset ring-black/5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring dark:bg-card dark:ring-white/10",
          mostrarCabecalho && "mt-3"
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 hidden bg-[radial-gradient(circle_at_center,hsl(75_6%_20%/0.7),transparent_72%)] dark:block"
        />

        {/* Pôster WebP imediato no SSR e fallback T0/T1 Conjunto (CLS = 0) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterAtual}
          alt={presetAtual.descricaoAcessivel}
          className={cn(
            "relative h-full w-full object-contain transition-opacity duration-200",
            emModo3DAtivo ? "opacity-0" : "opacity-100"
          )}
        />

        {alvo3D.modo !== "imagem" && (
          <canvas
            key={`${kit}-${nivelEfetivo}-${cenaKey}`}
            ref={canvasRef}
            role="img"
            aria-label={`Modelo 3D interativo do ${tituloExibido}. Use as setas esquerda e direita para girar, mais e menos para aproximar e zero para voltar à vista do conjunto.`}
            className={cn(
              "absolute inset-0 block h-full w-full touch-none transition-opacity duration-200",
              emModo3DAtivo
                ? "pointer-events-auto opacity-100"
                : "pointer-events-none opacity-0"
            )}
          />
        )}
      </div>

      <figcaption className="mt-2 text-xs text-muted-foreground">
        {rotuloLegendaStage}
      </figcaption>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Itens e vistas do kit"
          className="flex flex-wrap items-center gap-1.5"
        >
          {focos.map((item) => {
            const ativo = focoEfetivo === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={ativo}
                onClick={() => selecionarFoco(item.id)}
                className={cn(
                  "min-h-11 rounded-full px-3 text-xs font-medium sm:min-h-8",
                  ativo
                    ? "bg-foreground text-background hover:bg-foreground/90 hover:text-background"
                    : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.rotulo}
              </Button>
            );
          })}
        </div>

        {emModo3DAtivo && (
          <div
            role="group"
            aria-label="Controles da câmera 3D"
            className="flex flex-wrap items-center gap-1"
          >
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Girar à esquerda"
              onClick={() => viewerRef.current?.girarPasso((-15 * Math.PI) / 180)}
              className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
            >
              <ArrowCounterClockwise size={15} aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Girar à direita"
              onClick={() => viewerRef.current?.girarPasso((15 * Math.PI) / 180)}
              className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
            >
              <ArrowClockwise size={15} aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Aproximar câmera"
              onClick={() => viewerRef.current?.aproximarPasso(0.04)}
              className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
            >
              <MagnifyingGlassPlus size={15} aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Afastar câmera"
              onClick={() => viewerRef.current?.aproximarPasso(-0.04)}
              className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
            >
              <MagnifyingGlassMinus size={15} aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label="Resetar vista"
              onClick={() => {
                selecionarFoco("conjunto");
                viewerRef.current?.irParaFoco("conjunto");
              }}
              className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
            >
              <House size={15} aria-hidden />
            </Button>
          </div>
        )}
      </div>

      {anuncioVivo && (
        <p className="sr-only" aria-live="polite">
          {anuncioVivo}
        </p>
      )}
    </figure>
  );
}
