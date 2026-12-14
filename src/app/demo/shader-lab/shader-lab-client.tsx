"use client";

import { useCallback, useMemo, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowsClockwise, Scales } from "@phosphor-icons/react";
import { BotaoShader } from "@/components/retrospectiva/botao-shader";
import { RetroShaderCanvas } from "@/components/retrospectiva/shader-canvas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  criarCenaRetro,
  type RetroBackend,
  type RetroCenaId,
  type RetroNivel,
} from "@/lib/retrospectiva-shader/cena";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import {
  compararFramesRGBA,
  type ResultadoFrameDiff,
} from "@/lib/retrospectiva-shader/frame-diff";

interface StatusPainel {
  backend: RetroBackend;
  nivel: RetroNivel;
  motivo: string;
}

const CENAS_OPCOES: ReadonlyArray<{ id: RetroCenaId; label: string }> = [
  { id: "capa", label: "Capa" },
  { id: "panorama", label: "Panorama" },
  { id: "afinidade", label: "Afinidade" },
  { id: "arte_final", label: "Arte final" },
];

const SEEDS_PRESET = [
  "joao-silva-2026",
  "maria-clara-dpp",
  "turma-01-realiza",
  "especialista-08",
] as const;

export function ShaderLabClient() {
  const [cenaId, setCenaId] = useState<RetroCenaId>("capa");
  const [seed, setSeed] = useState<string>("joao-silva-2026");
  const [comecando, setComecando] = useState<boolean>(false);
  const [tempoCongelado, setTempoCongelado] = useState<boolean>(true);
  const [ponteiro, setPonteiro] = useState<{ x: number; y: number }>({
    x: 0.54,
    y: 0.42,
  });

  const [statusGpu, setStatusGpu] = useState<StatusPainel | null>(null);
  const [statusGl, setStatusGl] = useState<StatusPainel | null>(null);
  const [statusPoster, setStatusPoster] = useState<StatusPainel | null>(null);

  const instGpuRef = useRef<InstanciaRetroShader | null>(null);
  const instGlRef = useRef<InstanciaRetroShader | null>(null);

  const [diffResultado, setDiffResultado] =
    useState<ResultadoFrameDiff | null>(null);
  const [diffErro, setDiffErro] = useState<string | null>(null);
  const [diffExecutando, setDiffExecutando] = useState<boolean>(false);

  const cena = useMemo(
    () => criarCenaRetro({ id: cenaId, seed, comecando }),
    [cenaId, seed, comecando]
  );

  const handlePointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setPonteiro({ x, y });
  }, []);

  const rodarFrameDiff = useCallback(async () => {
    setDiffErro(null);
    const gpu = instGpuRef.current;
    const gl = instGlRef.current;

    if (!gpu || !gl) {
      setDiffResultado(null);
      setDiffErro(
        "Os dois motores (WebGPU e WebGL 2) precisam estar ativos para comparar pixels."
      );
      return;
    }

    const estadoGpu = gpu.lerEstado();
    const estadoGl = gl.lerEstado();
    if (estadoGpu.backend !== "webgpu" || estadoGl.backend !== "webgl2") {
      setDiffResultado(null);
      setDiffErro(
        `Backends ativos no momento: ${estadoGpu.backend} e ${estadoGl.backend}. WebGPU precisa estar disponível no navegador para comparação direta.`
      );
      return;
    }

    setDiffExecutando(true);
    try {
      const [frameGpu, frameGl] = await Promise.all([
        gpu.capturarFrame(),
        gl.capturarFrame(),
      ]);
      if (!frameGpu || !frameGl) {
        setDiffResultado(null);
        setDiffErro("Não foi possível capturar os quadros dos dois canvases.");
        return;
      }
      setDiffResultado(compararFramesRGBA(frameGpu, frameGl, 8));
    } catch (err) {
      setDiffResultado(null);
      setDiffErro(
        err instanceof Error ? err.message : "Falha ao executar frame-diff."
      );
    } finally {
      setDiffExecutando(false);
    }
  }, []);

  const tempoFixo = tempoCongelado ? 1.2 : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Laboratório interno de shaders
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Paridade WebGPU, WebGL 2 e Poster T0
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Comparação lado a lado do shader de papel algodão escuro e grainy
            gradient da retrospectiva.
          </p>
        </div>

        <Link
          href="/demo"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} aria-hidden />
          Voltar para demonstração
        </Link>
      </header>

      <section
        aria-label="Controles da cena"
        className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="shader-lab-cena">Cena</Label>
          <Select
            value={cenaId}
            onValueChange={(val) => {
              if (val) setCenaId(val as RetroCenaId);
            }}
          >
            <SelectTrigger id="shader-lab-cena">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CENAS_OPCOES.map((op) => (
                <SelectItem key={op.id} value={op.id}>
                  {op.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="shader-lab-seed">Seed da pessoa</Label>
          <Input
            id="shader-lab-seed"
            type="text"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="Digite uma seed"
          />
        </div>

        <div className="flex flex-col justify-end gap-2">
          <Button
            type="button"
            variant={comecando ? "default" : "outline"}
            onClick={() => setComecando((v) => !v)}
          >
            {comecando ? "Estado: começando (calmo)" : "Estado: jornada ativa"}
          </Button>
          <Button
            type="button"
            variant={tempoCongelado ? "default" : "outline"}
            onClick={() => setTempoCongelado((v) => !v)}
          >
            <ArrowsClockwise size={16} aria-hidden />
            {tempoCongelado
              ? "Tempo congelado (t = 1,2s)"
              : "Animação contínua"}
          </Button>
        </div>

        <div className="flex flex-col justify-end gap-2">
          <Button
            type="button"
            onClick={rodarFrameDiff}
            disabled={diffExecutando}
            className="w-full"
          >
            <Scales size={16} aria-hidden />
            {diffExecutando ? "Comparando..." : "Rodar frame-diff"}
          </Button>
          <div className="flex flex-wrap gap-1.5">
            {SEEDS_PRESET.map((preset) => (
              <Button
                key={preset}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setSeed(preset)}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-label="Grade de comparação dos backends"
        className="grid gap-4 lg:grid-cols-3"
      >
        <div className="space-y-2 rounded-xl border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">WebGPU (WGSL nativo)</h2>
            <Badge variant="outline">
              {statusGpu
                ? `${statusGpu.backend} · ${statusGpu.nivel}`
                : "iniciando"}
            </Badge>
          </div>
          <div
            onPointerMove={handlePointerMove}
            className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border/70"
          >
            <RetroShaderCanvas
              cena={cena}
              ponteiro={ponteiro}
              forcarBackend="webgpu"
              tempoFixo={tempoFixo}
              onStatus={setStatusGpu}
              onInstancia={(inst) => {
                instGpuRef.current = inst;
              }}
              className="h-full w-full"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Motivo: {statusGpu?.motivo ?? "aguardando montagem"}
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">WebGL 2 (GLSL 300 es)</h2>
            <Badge variant="outline">
              {statusGl
                ? `${statusGl.backend} · ${statusGl.nivel}`
                : "iniciando"}
            </Badge>
          </div>
          <div
            onPointerMove={handlePointerMove}
            className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border/70"
          >
            <RetroShaderCanvas
              cena={cena}
              ponteiro={ponteiro}
              forcarBackend="webgl2"
              tempoFixo={tempoFixo}
              onStatus={setStatusGl}
              onInstancia={(inst) => {
                instGlRef.current = inst;
              }}
              className="h-full w-full"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Motivo: {statusGl?.motivo ?? "aguardando montagem"}
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Poster estático (T0)</h2>
            <Badge variant="outline">
              {statusPoster
                ? `${statusPoster.backend} · ${statusPoster.nivel}`
                : "poster · T0"}
            </Badge>
          </div>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border/70">
            <RetroShaderCanvas
              cena={cena}
              forcarBackend="poster"
              onStatus={setStatusPoster}
              className="h-full w-full"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Motivo: {statusPoster?.motivo ?? "override_poster"}
          </p>
        </div>
      </section>

      <section
        aria-label="Resultado do frame-diff"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2 className="text-base font-semibold">
          Diagnóstico pixel a pixel (frame-diff)
        </h2>

        {diffErro && (
          <p className="mt-2 text-sm text-destructive">{diffErro}</p>
        )}

        {!diffErro && !diffResultado && (
          <p className="mt-2 text-sm text-muted-foreground">
            Use o botão acima para capturar os dois canvases no mesmo instante
            e medir a diferença por canal RGBA. Dica: mantenha o tempo congelado
            para comparação determinística.
          </p>
        )}

        {diffResultado && (
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border/70 p-3">
              <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                MAE RGB médio
              </dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {diffResultado.maeRgb.toFixed(2)} / 255
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Diferença máxima
              </dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {diffResultado.maxDiff}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Dentro da tolerância (&lt;= {diffResultado.tolerancia})
              </dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {diffResultado.pctDentroTolerancia.toFixed(2)}%
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                MAE R / G / B / A
              </dt>
              <dd className="mt-1 text-sm font-medium tabular-nums">
                {diffResultado.maePorCanal.map((v) => v.toFixed(2)).join(" · ")}
              </dd>
            </div>
          </dl>
        )}
      </section>
      <section
        aria-label="Comparação de botões com shader"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2 className="text-base font-semibold">
          Botões com shader (face acetinada vs. borda iluminada)
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare a borda fosca que só acende perto do dedo (padrão escolhido)
          com a borda de luz contínua bem baixa, tanto na face acetinada
          multicolor quanto no botão glassy com anel shader.
        </p>
        <div className="mt-4 grid gap-4 rounded-xl bg-[#102528] p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col items-start gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
              Cetim · borda ao toque
            </span>
            <BotaoShader variante="cetim" borda="toque" className="h-11 w-full px-5 text-sm">
              Ver retrospectiva
            </BotaoShader>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
              Cetim · borda contínua
            </span>
            <BotaoShader variante="cetim" borda="continua" className="h-11 w-full px-5 text-sm">
              Salvar meu card
            </BotaoShader>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
              Glassy · borda ao toque
            </span>
            <BotaoShader variante="borda" borda="toque" className="h-11 w-full px-5 text-sm">
              Guardar este
            </BotaoShader>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
              Glassy · borda contínua
            </span>
            <BotaoShader variante="borda" borda="continua" className="h-11 w-full px-5 text-sm">
              Personalizar
            </BotaoShader>
          </div>
        </div>
      </section>
    </main>
  );
}
