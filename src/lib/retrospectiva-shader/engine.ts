// Motor imperativo WebGPU + WebGL 2 para a Retrospectiva.
// Mantém paridade entre backends, zero alocações no hot loop, pausa fora do viewport/aba
// e recuperação automática (1x) antes de cair para o poster T0.

import type { RetroBackend, RetroCenaConfig, RetroNivel } from "./cena";
import type { FrameRGBA } from "./frame-diff";
import { RETRO_GLSL_FRAGMENT, RETRO_GLSL_VERTEX } from "./glsl";
import {
  avaliarSondaRetro,
  calcularP95,
  type DecisaoTierRetro,
  type MotivoTierRetro,
} from "./tiering";
import chapas from "./chapas.webp";
import { escreverEntrada } from "./formacao";
import { ORDEM_MATRIZES } from "./matrizes";
import { RETRO_WGSL_SHADER } from "./wgsl";

// Tipos locais mínimos de WebGPU para não depender de @webgpu/types no tsconfig do projeto
interface GpuBufferLike {
  mapAsync: (mode: number) => Promise<void>;
  getMappedRange: () => ArrayBuffer;
  unmap: () => void;
  destroy: () => void;
}

interface GpuTextureViewLike {
  readonly label?: string;
}

interface GpuTextureLike {
  createView: () => GpuTextureViewLike;
  destroy: () => void;
}

interface GpuRenderPassEncoderLike {
  setPipeline: (pipeline: unknown) => void;
  setBindGroup: (index: number, bindGroup: unknown) => void;
  draw: (vertexCount: number) => void;
  end: () => void;
}

interface GpuCommandEncoderLike {
  beginRenderPass: (desc: unknown) => GpuRenderPassEncoderLike;
  copyTextureToBuffer: (
    source: { texture: GpuTextureLike },
    destination: { buffer: GpuBufferLike; bytesPerRow: number; rowsPerImage: number },
    copySize: { width: number; height: number; depthOrArrayLayers: number }
  ) => void;
  finish: () => unknown;
}

interface GpuQueueLike {
  writeBuffer: (buffer: GpuBufferLike, bufferOffset: number, data: BufferSource) => void;
  submit: (commandBuffers: unknown[]) => void;
  copyExternalImageToTexture: (origem: { source: HTMLImageElement }, destino: { texture: GpuTextureLike }, tamanho: [number, number]) => void;
}

interface GpuShaderModuleLike {
  getCompilationInfo?: () => Promise<{
    messages: ReadonlyArray<{ type: string; message: string }>;
  }>;
}

interface GpuDeviceLike {
  lost: Promise<{ reason?: string; message?: string }>;
  queue: GpuQueueLike;
  createTexture: (desc: { size: [number, number]; format: string; usage: number }) => GpuTextureLike;
  createSampler: (desc: { minFilter: string; magFilter: string }) => unknown;
  createShaderModule: (desc: { code: string }) => GpuShaderModuleLike;
  createBuffer: (desc: { size: number; usage: number }) => GpuBufferLike;
  createBindGroupLayout: (desc: unknown) => unknown;
  createPipelineLayout: (desc: unknown) => unknown;
  createRenderPipeline: (desc: unknown) => { getBindGroupLayout?: (idx: number) => unknown };
  createBindGroup: (desc: unknown) => unknown;
  createCommandEncoder: () => GpuCommandEncoderLike;
  destroy: () => void;
}

interface GpuAdapterLike {
  requestDevice: () => Promise<GpuDeviceLike>;
}

interface GpuCanvasContextLike {
  configure: (desc: {
    device: GpuDeviceLike;
    format: string;
    usage: number;
    alphaMode: "opaque" | "premultiplied";
  }) => void;
  getCurrentTexture: () => GpuTextureLike;
  unconfigure?: () => void;
}

interface GpuLike {
  requestAdapter: (opts?: { powerPreference?: string }) => Promise<GpuAdapterLike | null>;
  getPreferredCanvasFormat: () => string;
}

interface NavigatorComGpu extends Navigator {
  gpu?: GpuLike;
}

export interface StatusMotorRetro {
  backend: RetroBackend;
  nivel: RetroNivel;
  motivo: MotivoTierRetro;
}

export interface EstadoLeituraMotorRetro {
  backend: RetroBackend;
  nivel: RetroNivel;
  fpsEstimado: number;
  p95Ms: number | null;
}

export interface OpcoesMotorRetro {
  cena: RetroCenaConfig;
  decisaoInicial: DecisaoTierRetro;
  forcarBackend?: RetroBackend | "auto";
  ativoInicial?: boolean;
  tempoFixoInicial?: number | null;
  lerTempoDaCena?: () => number | undefined;
  signal?: AbortSignal;
  onStatus?: (status: StatusMotorRetro) => void;
  onFirstFrame?: () => void;
}

export interface InstanciaRetroShader {
  atualizarCena: (cena: RetroCenaConfig) => void;
  atualizarProgressoCena: (progresso: number) => void;
  dispararRipple: (x: number, y: number, forca?: number) => void;
  atualizarPonteiro: (x: number, y: number) => void;
  atualizarDeslocamento: (deslocamento: number) => void;
  definirAtivo: (ativo: boolean) => void;
  definirTempoFixo: (tempoSegundos: number | null) => void;
  capturarFrame: () => Promise<FrameRGBA | null>;
  lerEstado: () => EstadoLeituraMotorRetro;
  dispose: () => void;
}

const BYTES_UNIFORMS = 64 * 4;
const MAX_DIMENSAO_PX = 4096;
const AMOSTRAS_SONDA = 48;

function srgbParaLinear(c: number): number {
  const clamped = c < 0.0001 ? 0.0001 : c > 1 ? 1 : c;
  return clamped <= 0.04045 ? clamped / 12.92 : Math.pow((clamped + 0.055) / 1.055, 2.4);
}

function derivarSeedVec(seedNumerica: number): [number, number] {
  // Mantém valores pequenos para preservar precisão de f32 em GPUs móveis
  const sx = 1 + ((seedNumerica & 0xffff) / 65535) * 31;
  const sy = 1 + (((seedNumerica >>> 16) & 0xffff) / 65535) * 31;
  return [sx, sy];
}

// As duas APIs compartilham a imagem decodificada. As máscaras e o desfoque
// são preparados por scripts/gerar-atlas-retrospectiva.mjs fora do navegador.
let atlasCarregado: Promise<HTMLImageElement> | undefined;
function carregarAtlas() {
  if (!atlasCarregado) {
    const imagem = new Image();
    imagem.src = chapas.src;
    atlasCarregado = imagem.decode().then(() => imagem).catch(erro => {
      atlasCarregado = undefined;
      throw erro;
    });
  }
  return atlasCarregado;
}

let cacheBackends: { webgpu: boolean; webgl2: boolean } | null = null;
// Garante que uma montagem abortada (React Strict Mode) nunca desconfigure o canvas de uma montagem mais nova
const donoDoCanvas = new WeakMap<HTMLCanvasElement, symbol>();

export function detectarBackendsRetro(): { webgpu: boolean; webgl2: boolean } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { webgpu: false, webgl2: false };
  }
  if (cacheBackends) {
    return cacheBackends;
  }
  const nav = navigator as NavigatorComGpu;
  const webgpu = Boolean(nav.gpu && typeof nav.gpu.requestAdapter === "function");

  let webgl2 = false;
  try {
    const testCanvas = document.createElement("canvas");
    const gl = testCanvas.getContext("webgl2");
    if (gl) {
      webgl2 = true;
    }
  } catch {
    webgl2 = false;
  }

  cacheBackends = { webgpu, webgl2 };
  return cacheBackends;
}

interface DriverBackend {
  backend: Exclude<RetroBackend, "poster">;
  renderizar: (uniforms: Float32Array) => void;
  redimensionar: (largura: number, altura: number) => void;
  capturar: (uniforms: Float32Array, largura: number, altura: number) => Promise<FrameRGBA | null>;
  dispose: () => void;
}

async function criarDriverWebGPU(
  canvas: HTMLCanvasElement,
  onPerdaContexto: () => void,
  tokenDono: symbol,
  atlas: HTMLImageElement,
  signal?: AbortSignal
): Promise<DriverBackend> {
  const nav = navigator as NavigatorComGpu;
  if (!nav.gpu) {
    throw new Error("WebGPU indisponível.");
  }

  const adapter = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (signal?.aborted) {
    throw new Error("Montagem WebGPU cancelada.");
  }
  if (!adapter) {
    throw new Error("Adaptador WebGPU não encontrado.");
  }

  const device = await adapter.requestDevice();
  if (signal?.aborted) {
    device.destroy();
    throw new Error("Montagem WebGPU cancelada.");
  }
  const shaderModule = device.createShaderModule({ code: RETRO_WGSL_SHADER });
  if (shaderModule.getCompilationInfo) {
    const info = await shaderModule.getCompilationInfo();
    if (signal?.aborted) {
      device.destroy();
      throw new Error("Montagem WebGPU cancelada.");
    }
    const erro = info.messages.find((m) => m.type === "error");
    if (erro) {
      device.destroy();
      throw new Error(`Erro WGSL: ${erro.message}`);
    }
  }

  if (donoDoCanvas.get(canvas) !== tokenDono) {
    device.destroy();
    throw new Error("Canvas assumido por nova montagem.");
  }

  // Só solicita o contexto "webgpu" depois do WGSL validado — evita travar o mesmo canvas contra fallback webgl2
  const context = canvas.getContext("webgpu") as unknown as GpuCanvasContextLike | null;
  if (!context) {
    device.destroy();
    throw new Error("Contexto webgpu do canvas indisponível.");
  }

  const format = nav.gpu.getPreferredCanvasFormat();
  const usageRender =
    (globalThis as { GPUTextureUsage?: { RENDER_ATTACHMENT: number; COPY_SRC: number } })
      .GPUTextureUsage?.RENDER_ATTACHMENT ?? 0x10;
  const usageCopySrc =
    (globalThis as { GPUTextureUsage?: { COPY_SRC: number } }).GPUTextureUsage?.COPY_SRC ?? 0x01;

  let suportaCopySrc = true;
  try {
    context.configure({
      device,
      format,
      usage: usageRender | usageCopySrc,
      alphaMode: "opaque",
    });
  } catch {
    suportaCopySrc = false;
    context.configure({
      device,
      format,
      usage: usageRender,
      alphaMode: "opaque",
    });
  }

  const usageUniform =
    (globalThis as { GPUBufferUsage?: { UNIFORM: number; COPY_DST: number } })
      .GPUBufferUsage?.UNIFORM ?? 0x40;
  const usageCopyDst =
    (globalThis as { GPUBufferUsage?: { COPY_DST: number } }).GPUBufferUsage?.COPY_DST ?? 0x08;
  const usageMapRead =
    (globalThis as { GPUBufferUsage?: { MAP_READ: number } }).GPUBufferUsage?.MAP_READ ?? 0x01;
  const stageVertex =
    (globalThis as { GPUShaderStage?: { VERTEX: number } }).GPUShaderStage?.VERTEX ?? 0x1;
  const stageFragment =
    (globalThis as { GPUShaderStage?: { FRAGMENT: number } }).GPUShaderStage?.FRAGMENT ?? 0x2;
  const mapModeRead =
    (globalThis as { GPUMapMode?: { READ: number } }).GPUMapMode?.READ ?? 0x1;

  const uniformBuffer = device.createBuffer({
    size: BYTES_UNIFORMS,
    usage: usageUniform | usageCopyDst,
  });

  const tamanho: [number, number] = [atlas.width, atlas.height];
  // COPY_DST | TEXTURE_BINDING | RENDER_ATTACHMENT para uma fonte Canvas.
  const texturaChapas = device.createTexture({ size: tamanho, format: "rgba8unorm", usage: 0x16 });
  device.queue.copyExternalImageToTexture({ source: atlas }, { texture: texturaChapas }, tamanho);
  const filtro = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  const bindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: stageVertex | stageFragment,
        buffer: { type: "uniform" },
      },
      { binding: 1, visibility: stageFragment, texture: { sampleType: "float" } },
      { binding: 2, visibility: stageFragment, sampler: { type: "filtering" } },
    ],
  });

  const pipelineLayout = device.createPipelineLayout({
    bindGroupLayouts: [bindGroupLayout],
  });

  const pipeline = device.createRenderPipeline({
    layout: pipelineLayout,
    vertex: {
      module: shaderModule,
      entryPoint: "vs_main",
    },
    fragment: {
      module: shaderModule,
      entryPoint: "fs_main",
      targets: [{ format }],
    },
    primitive: {
      topology: "triangle-list",
    },
  });

  const bindGroup = device.createBindGroup({
    layout: bindGroupLayout,
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: texturaChapas.createView() },
      { binding: 2, resource: filtro },
    ],
  });

  let destruidoIntencionalmente = false;
  void device.lost.then((info) => {
    if (destruidoIntencionalmente) return;
    if (info?.reason === "destroyed") return;
    onPerdaContexto();
  });

  const executarPass = (encoder: GpuCommandEncoderLike, textura: GpuTextureLike) => {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: textura.createView(),
          clearValue: { r: 0.082, g: 0.086, b: 0.075, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  };

  return {
    backend: "webgpu",
    renderizar(uniforms) {
      device.queue.writeBuffer(uniformBuffer, 0, uniforms as unknown as BufferSource);
      const textura = context.getCurrentTexture();
      const encoder = device.createCommandEncoder();
      executarPass(encoder, textura);
      device.queue.submit([encoder.finish()]);
    },
    redimensionar() {
      // WebGPU reajusta a textura do swapchain automaticamente a partir de canvas.width/height
    },
    async capturar(uniforms, largura, altura) {
      if (largura <= 0 || altura <= 0 || !suportaCopySrc) return null;
      device.queue.writeBuffer(uniformBuffer, 0, uniforms as unknown as BufferSource);
      const textura = context.getCurrentTexture();
      const bytesPorLinhaSemPadding = largura * 4;
      const bytesPorLinha = Math.ceil(bytesPorLinhaSemPadding / 256) * 256;
      const staging = device.createBuffer({
        size: bytesPorLinha * altura,
        usage: usageMapRead | usageCopyDst,
      });

      try {
        const encoder = device.createCommandEncoder();
        executarPass(encoder, textura);
        encoder.copyTextureToBuffer(
          { texture: textura },
          { buffer: staging, bytesPerRow: bytesPorLinha, rowsPerImage: altura },
          { width: largura, height: altura, depthOrArrayLayers: 1 }
        );
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(mapModeRead);
        const mapped = new Uint8Array(staging.getMappedRange());
        const out = new Uint8ClampedArray(largura * altura * 4);
        const ehBgra = format.toLowerCase().startsWith("bgra");

        for (let y = 0; y < altura; y++) {
          const srcRow = y * bytesPorLinha;
          const dstRow = y * bytesPorLinhaSemPadding;
          for (let x = 0; x < largura; x++) {
            const s = srcRow + x * 4;
            const d = dstRow + x * 4;
            if (ehBgra) {
              out[d] = mapped[s + 2];
              out[d + 1] = mapped[s + 1];
              out[d + 2] = mapped[s];
              out[d + 3] = mapped[s + 3];
            } else {
              out[d] = mapped[s];
              out[d + 1] = mapped[s + 1];
              out[d + 2] = mapped[s + 2];
              out[d + 3] = mapped[s + 3];
            }
          }
        }
        staging.unmap();
        return { width: largura, height: altura, data: out };
      } finally {
        staging.destroy();
      }
    },
    dispose() {
      destruidoIntencionalmente = true;
      if (donoDoCanvas.get(canvas) === tokenDono) {
        try {
          context.unconfigure?.();
        } catch {
          // Ignora caso o contexto já tenha sido liberado pelo navegador
        }
      }
      texturaChapas.destroy();
      uniformBuffer.destroy();
      device.destroy();
    },
  };
}

function compilarShaderWebGL(
  gl: WebGL2RenderingContext,
  tipo: number,
  fonte: string
): WebGLShader {
  const shader = gl.createShader(tipo);
  if (!shader) {
    throw new Error("Falha ao alocar shader WebGL 2.");
  }
  gl.shaderSource(shader, fonte);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "Erro desconhecido";
    gl.deleteShader(shader);
    throw new Error(`Erro GLSL: ${log}`);
  }
  return shader;
}

function criarDriverWebGL2(
  canvas: HTMLCanvasElement,
  atlas: HTMLImageElement,
  onPerdaContexto: () => void
): DriverBackend {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
  });
  if (!gl) {
    throw new Error("WebGL 2 indisponível.");
  }

  const vs = compilarShaderWebGL(gl, gl.VERTEX_SHADER, RETRO_GLSL_VERTEX);
  const fs = compilarShaderWebGL(gl, gl.FRAGMENT_SHADER, RETRO_GLSL_FRAGMENT);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Falha ao criar programa WebGL 2.");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || "Erro ao linkar programa";
    gl.deleteProgram(program);
    throw new Error(`Erro link GLSL: ${log}`);
  }

  const uboIndex = gl.getUniformBlockIndex(program, "Uniforms");
  if (uboIndex === gl.INVALID_INDEX || uboIndex === 0xffffffff) {
    gl.deleteProgram(program);
    throw new Error("Bloco Uniforms não encontrado no shader GLSL.");
  }
  gl.uniformBlockBinding(program, uboIndex, 0);

  const texturaChapas = gl.createTexture();
  const ubo = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!ubo || !vao || !texturaChapas) {
    if (texturaChapas) gl.deleteTexture(texturaChapas);
    if (ubo) gl.deleteBuffer(ubo);
    if (vao) gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    throw new Error("Falha ao alocar UBO/VAO WebGL 2.");
  }

  gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
  gl.bufferData(gl.UNIFORM_BUFFER, BYTES_UNIFORMS, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);

  gl.useProgram(program);
  gl.bindVertexArray(vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texturaChapas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, "chapas"), 0);

  const handleLost = (e: Event) => {
    e.preventDefault();
    onPerdaContexto();
  };
  canvas.addEventListener("webglcontextlost", handleLost);

  const renderizarSync = (uniforms: Float32Array) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, uniforms);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    backend: "webgl2",
    renderizar: renderizarSync,
    redimensionar(largura, altura) {
      gl.viewport(0, 0, largura, altura);
    },
    async capturar(uniforms, largura, altura) {
      if (largura <= 0 || altura <= 0) return null;
      renderizarSync(uniforms);
      const bruto = new Uint8Array(largura * altura * 4);
      gl.readPixels(0, 0, largura, altura, gl.RGBA, gl.UNSIGNED_BYTE, bruto);

      // gl.readPixels lê de baixo para cima; invertendo Y alinhamos com WebGPU (topo-esquerda)
      const out = new Uint8ClampedArray(largura * altura * 4);
      const rowBytes = largura * 4;
      for (let y = 0; y < altura; y++) {
        const srcOffset = (altura - 1 - y) * rowBytes;
        const dstOffset = y * rowBytes;
        out.set(bruto.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
      }
      return { width: largura, height: altura, data: out };
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", handleLost);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.UNIFORM_BUFFER, null);
      gl.deleteTexture(texturaChapas);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(ubo);
      gl.deleteProgram(program);
    },
  };
}

export async function montarMotorRetro(
  canvas: HTMLCanvasElement,
  opcoes: OpcoesMotorRetro
): Promise<InstanciaRetroShader> {
  let disposed = Boolean(opcoes.signal?.aborted);
  const tokenDono = Symbol("retro-motor");
  if (!disposed) {
    donoDoCanvas.set(canvas, tokenDono);
  }
  let cenaAtual = opcoes.cena;
  let nivelAtual: RetroNivel = opcoes.decisaoInicial.nivel;
  let dprMax = opcoes.decisaoInicial.dprMax;
  let escalaResolucao = opcoes.decisaoInicial.escalaResolucao;
  let animar = opcoes.decisaoInicial.animar;
  let ativo = opcoes.ativoInicial ?? true;
  let tempoFixo: number | null = opcoes.tempoFixoInicial ?? null;
  let noViewport = true;
  let abaVisivel =
    typeof document === "undefined" ? true : !document.hidden;

  let ptrAlvoX = 0.5;
  let ptrAlvoY = 0.5;
  let ptrAtualX = 0.5;
  let ptrAtualY = 0.5;
  let deslocamentoAlvo = 0;
  let deslocamentoAtual = 0;
  let origem = opcoes.cena.cenaIndex;
  let destinoChapa = origem;
  let passagem = 1;
  let passagemManual = false;
  let sentidoPassagem = 1;

  // Ring buffer de 4 ripples simultâneos (x, y, inicioSeg, forca) — zero alocação no loop
  const ripplesX = new Float32Array(4);
  const ripplesY = new Float32Array(4);
  const ripplesInicio = new Float32Array([-10, -10, -10, -10]);
  const ripplesForca = new Float32Array(4);
  let rippleCursor = 0;
  let ultimoTempoSeg = 0;

  let larguraPx = 1;
  let alturaPx = 1;
  let primeiroQuadroEmitido = false;
  let tentativasReconstrucao = 0;
  let rafId: number | null = null;
  const limitarFundo = !opcoes.forcarBackend || opcoes.forcarBackend === "auto";
  let tempoAnimadoMs = 0;
  let ultimoDesenhoMs: number | null = null;
  let proximoDesenhoMs = 0;
  let ultimoFrameMs: number | null = null;
  let fpsEstimado = 60;
  let p95Ms: number | null = null;

  const uniforms = new Float32Array(BYTES_UNIFORMS / 4);
  const sondaAmostras = new Float64Array(AMOSTRAS_SONDA);
  let sondaCount = 0;
  let sondaAvaliada = false;

  let driver: DriverBackend | null = null;

  const canaisDoVidro = [4, 5, 20, 21, 22];
  const destino = new Float32Array(24);
  const prepararVidro = (cena: RetroCenaConfig) => {
    destino.set(derivarSeedVec(cena.seedNumerica), 6);
    destino.set(cena.ancora, 4);
    destino.set(cena.corLima.map(srgbParaLinear), 8);
    destino.set(cena.corAmarelo.map(srgbParaLinear), 12);
    destino.set(cena.corProfundidade.map(srgbParaLinear), 16);
    destino.set([cena.rotacao, cena.graoPapel, cena.intensidadeLuz], 20);
    for (const offset of [8, 12, 16]) uniforms.set(destino.subarray(offset, offset + 3), offset);
  };
  const guardarTintasDeSaida = () => {
    uniforms.set(destino.subarray(8, 11), 44);
    uniforms.set(destino.subarray(12, 15), 48);
    uniforms.set(destino.subarray(16, 19), 52);
  };
  prepararVidro(cenaAtual);
  uniforms.set(destino);
  guardarTintasDeSaida();
  let ultimoVidro = 0;
  const preencherUniforms = (tempoSegundos: number) => {
    const dt = Math.max(0, tempoSegundos - ultimoVidro);
    const mistura = tempoFixo !== null ? 1 : 1 - Math.exp(-5.2 * dt);
    ultimoVidro = tempoSegundos;
    for (const i of canaisDoVidro) uniforms[i] += (destino[i] - uniforms[i]) * mistura;

    uniforms[0] = larguraPx;
    uniforms[1] = alturaPx;
    uniforms[2] = ptrAtualX;
    uniforms[3] = ptrAtualY;
    uniforms[6] = destino[6];
    uniforms[7] = destino[7];
    uniforms[11] = tempoSegundos;
    if (!passagemManual) passagem = tempoFixo !== null ? 1 : Math.min(1, passagem + dt / 0.74);
    uniforms[15] = origem;
    uniforms[40] = destinoChapa;
    uniforms[41] = passagem;
    uniforms[42] = sentidoPassagem;
    escreverEntrada(uniforms, cenaAtual.id, opcoes.lerTempoDaCena?.() ?? Infinity);
    uniforms[19] = cenaAtual.comecando ? 1 : 0;
    uniforms[23] = deslocamentoAtual;

    // 4 slots de ondas de choque interativas (x, y, idadeSeg, forca)
    for (let i = 0; i < 4; i++) {
      const base = 24 + i * 4;
      uniforms[base] = ripplesX[i];
      uniforms[base + 1] = ripplesY[i];
      uniforms[base + 2] =
        ripplesForca[i] > 0 ? tempoSegundos - ripplesInicio[i] : 99;
      uniforms[base + 3] = ripplesForca[i];
    }
  };

  const atualizarTamanhoCanvas = () => {
    // O player amplia a textura por CSS depois de desenhá-la em meia resolução.
    const cssW = Math.max(1, canvas.clientWidth);
    const cssH = Math.max(1, canvas.clientHeight);
    const escala = Math.min(
      Math.min(window.devicePixelRatio || 1, dprMax) * escalaResolucao,
      MAX_DIMENSAO_PX / Math.max(cssW, cssH),
      limitarFundo ? Math.sqrt((nivelAtual === "T2" ? 120000 : 74000) / (cssW * cssH)) : Infinity
    );
    const nextW = Math.max(1, Math.round(cssW * escala));
    const nextH = Math.max(1, Math.round(cssH * escala));

    if (nextW !== larguraPx || nextH !== alturaPx || canvas.width !== nextW || canvas.height !== nextH) {
      proximoDesenhoMs = 0;
      larguraPx = nextW;
      alturaPx = nextH;
      canvas.width = nextW;
      canvas.height = nextH;
      driver?.redimensionar(nextW, nextH);
    }
  };

  const pararLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ultimoFrameMs = ultimoDesenhoMs = null;
    proximoDesenhoMs = 0;
  };

  const cairParaPoster = (motivo: MotivoTierRetro) => {
    if (disposed) return;
    nivelAtual = "T0";
    animar = false;
    pararLoop();
    driver?.dispose();
    driver = null;
    opcoes.onStatus?.({
      backend: "poster",
      nivel: "T0",
      motivo,
    });
  };

  const iniciarDriver = async (backendDesejado: Exclude<RetroBackend, "poster">): Promise<DriverBackend> => {
    const onPerda = () => {
      if (disposed) return;
      if (tentativasReconstrucao >= 1) {
        cairParaPoster("contexto_perdido");
        return;
      }
      tentativasReconstrucao += 1;
      pararLoop();
      driver?.dispose();
      driver = null;
      // Se o WebGPU perdeu o device no modo auto, degrada direto pro gêmeo WebGL 2 antes de cair pro poster
      const proximoAlvo: Exclude<RetroBackend, "poster"> =
        backendDesejado === "webgpu" && opcoes.forcarBackend !== "webgpu"
          ? "webgl2"
          : backendDesejado;
      void tentarBoot(proximoAlvo, true);
    };

    const atlas = await carregarAtlas();
    if (disposed || opcoes.signal?.aborted) throw new DOMException("Montagem encerrada", "AbortError");
    if (backendDesejado === "webgpu") {
      try {
        return await criarDriverWebGPU(canvas, onPerda, tokenDono, atlas, opcoes.signal);
      } catch (err) {
        if (opcoes.signal?.aborted || disposed) {
          throw err;
        }
        if (opcoes.forcarBackend === "webgpu") {
          throw err;
        }
        return criarDriverWebGL2(canvas, atlas, onPerda);
      }
    }
    return criarDriverWebGL2(canvas, atlas, onPerda);
  };

  const tentarBoot = async (
    alvo: Exclude<RetroBackend, "poster">,
    ehRecuperacao: boolean
  ) => {
    try {
      const novoDriver = await iniciarDriver(alvo);
      if (disposed) {
        novoDriver.dispose();
        return;
      }
      driver = novoDriver;
      atualizarTamanhoCanvas();
      opcoes.onStatus?.({
        backend: novoDriver.backend,
        nivel: nivelAtual,
        motivo: ehRecuperacao || novoDriver.backend !== opcoes.decisaoInicial.backend
          ? novoDriver.backend === "webgpu"
            ? "webgpu_ativo"
            : "webgl2_fallback"
          : opcoes.decisaoInicial.motivo,
      });
      renderizarUnicoOuLoop();
    } catch {
      if (disposed || opcoes.signal?.aborted) return;
      cairParaPoster(ehRecuperacao ? "contexto_perdido" : "erro_gpu");
    }
  };

  const executarQuadro = (agoraMs: number) => {
    if (disposed || !driver) return;

    if (ultimoDesenhoMs !== null) tempoAnimadoMs += Math.max(0, agoraMs - ultimoDesenhoMs);
    ultimoDesenhoMs = agoraMs;

    // Suavização fluida (spring-like damping) sem alocação
    ptrAtualX += (ptrAlvoX - ptrAtualX) * 0.16;
    ptrAtualY += (ptrAlvoY - ptrAtualY) * 0.16;
    deslocamentoAtual += (deslocamentoAlvo - deslocamentoAtual) * 0.22;

    const tempoSegundos =
      tempoFixo !== null ? tempoFixo : tempoAnimadoMs * 0.001;
    ultimoTempoSeg = tempoSegundos;
    preencherUniforms(tempoSegundos);
    try {
      driver.renderizar(uniforms);
    } catch {
      cairParaPoster("erro_gpu");
      return;
    }

    if (!primeiroQuadroEmitido) {
      primeiroQuadroEmitido = true;
      opcoes.onFirstFrame?.();
    }
  };

  const tick = (agoraMs: number) => {
    if (disposed || !driver) return;
    if (!ativo || !noViewport || !abaVisivel) {
      rafId = null;
      ultimoFrameMs = null;
      return;
    }
    if (ultimoFrameMs !== null) {
      const dt = agoraMs - ultimoFrameMs;
      if (dt > 0 && dt < 1500) {
        fpsEstimado = Math.round(1000 / dt);
        if (!sondaAvaliada && sondaCount < AMOSTRAS_SONDA) {
          sondaAmostras[sondaCount] = dt;
          sondaCount += 1;
          if (sondaCount === AMOSTRAS_SONDA) {
            sondaAvaliada = true;
            const p95 = calcularP95(Array.from(sondaAmostras));
            p95Ms = p95;
            const avaliacao = avaliarSondaRetro(nivelAtual, p95);
            if (avaliacao.cairParaPoster) {
              cairParaPoster("sonda_lenta");
              return;
            }
            if (avaliacao.nivelRecomendado !== nivelAtual) {
              nivelAtual = avaliacao.nivelRecomendado;
              dprMax = avaliacao.dprMax;
              escalaResolucao = avaliacao.escalaResolucao;
              atualizarTamanhoCanvas();
              opcoes.onStatus?.({
                backend: driver.backend,
                nivel: nivelAtual,
                motivo: "sonda_lenta",
              });
            }
          }
        }
      }
    }
    ultimoFrameMs = agoraMs;

    // O texto e o gesto seguem o refresh da tela. A luz ambiente precisa de
    // menos quadros, exceto na transição entre duas composições.
    if (!limitarFundo || passagem < 1 || agoraMs + 1 >= proximoDesenhoMs) {
      executarQuadro(agoraMs);
      proximoDesenhoMs = agoraMs + 1000 / 30;
    }
    if (animar && tempoFixo === null && ativo && noViewport && abaVisivel && !disposed) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  };

  const renderizarUnicoOuLoop = () => {
    if (disposed || !driver) return;
    if (!ativo || !noViewport || !abaVisivel) {
      pararLoop();
      return;
    }
    if (animar && tempoFixo === null) {
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    } else {
      pararLoop();
      executarQuadro(performance.now());
    }
  };

  const handleVisibility = () => {
    abaVisivel = !document.hidden;
    if (abaVisivel) {
      renderizarUnicoOuLoop();
    } else {
      pararLoop();
    }
  };

  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const visivel = entries.some((entry) => entry.isIntersecting);
        noViewport = visivel;
        if (visivel) {
          renderizarUnicoOuLoop();
        } else {
          pararLoop();
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(canvas);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      atualizarTamanhoCanvas();
      renderizarUnicoOuLoop();
    });
    resizeObserver.observe(canvas);
  }

  document.addEventListener("visibilitychange", handleVisibility);

  const backendInicial =
    opcoes.decisaoInicial.backend === "poster"
      ? "webgl2"
      : opcoes.decisaoInicial.backend;
  await tentarBoot(backendInicial, false);

  return {
    atualizarCena(novaCena) {
      passagemManual = false;
      if (novaCena.cenaIndex !== destinoChapa) {
        const anterior = destinoChapa;
        sentidoPassagem = (novaCena.ordemNarrativa ?? novaCena.cenaIndex) > (cenaAtual.ordemNarrativa ?? anterior) ? 1 : -1;
        if (novaCena.cenaIndex === origem || passagem >= 0.5) guardarTintasDeSaida();
        if (novaCena.cenaIndex === origem) {
          passagem = 1 - passagem;
          origem = anterior;
        } else {
          origem = passagem < 0.5 ? origem : anterior;
          passagem = 0;
        }
        destinoChapa = novaCena.cenaIndex;
      }
      cenaAtual = novaCena;
      prepararVidro(novaCena);
      renderizarUnicoOuLoop();
    },
    atualizarProgressoCena(progresso) {
      const valor = Math.max(0, Math.min(ORDEM_MATRIZES.length - 1, progresso));
      guardarTintasDeSaida();
      origem = Math.floor(valor);
      destinoChapa = Math.ceil(valor);
      passagem = valor - origem;
      passagemManual = true;
      renderizarUnicoOuLoop();
    },
    dispararRipple(x, y, forca = 1) {
      const idx = rippleCursor & 3;
      rippleCursor += 1;
      ripplesX[idx] = x < 0 ? 0 : x > 1 ? 1 : x;
      ripplesY[idx] = y < 0 ? 0 : y > 1 ? 1 : y;
      ripplesInicio[idx] = ultimoTempoSeg;
      ripplesForca[idx] = forca;
      renderizarUnicoOuLoop();
    },
    atualizarPonteiro(x, y) {
      ptrAlvoX = x < 0 ? 0 : x > 1 ? 1 : x;
      ptrAlvoY = y < 0 ? 0 : y > 1 ? 1 : y;
      if (!animar || tempoFixo !== null) {
        ptrAtualX = ptrAlvoX;
        ptrAtualY = ptrAlvoY;
        renderizarUnicoOuLoop();
      }
    },
    atualizarDeslocamento(deslocamento) {
      deslocamentoAlvo = deslocamento;
      if (!animar || tempoFixo !== null) {
        deslocamentoAtual = deslocamento;
        renderizarUnicoOuLoop();
      }
    },
    definirAtivo(novoAtivo) {
      ativo = novoAtivo;
      if (ativo) {
        renderizarUnicoOuLoop();
      } else {
        pararLoop();
      }
    },
    definirTempoFixo(novoTempo) {
      tempoFixo = novoTempo;
      renderizarUnicoOuLoop();
    },
    async capturarFrame() {
      if (disposed || !driver) return null;
      atualizarTamanhoCanvas();
      const tempoSegundos =
        tempoFixo !== null
          ? tempoFixo
          : tempoAnimadoMs * 0.001;
      preencherUniforms(tempoSegundos);
      return driver.capturar(uniforms, larguraPx, alturaPx);
    },
    lerEstado() {
      return {
        backend: driver ? driver.backend : "poster",
        nivel: nivelAtual,
        fpsEstimado,
        p95Ms,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pararLoop();
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      driver?.dispose();
      driver = null;
    },
  };
}
