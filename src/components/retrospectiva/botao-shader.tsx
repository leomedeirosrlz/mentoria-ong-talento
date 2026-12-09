"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export type BotaoShaderVariante = "cetim" | "borda";
export type BotaoShaderBorda = "toque" | "continua";

interface BotaoShaderProps {
  children: ReactNode;
  variante?: BotaoShaderVariante;
  /** "toque" = borda fosca que acende um reflexo curto perto do dedo; "continua" = luz contínua baixa no perímetro */
  borda?: BotaoShaderBorda;
  onClick?: () => void;
  onRipple?: (x: number, y: number, forca?: number) => void;
  className?: string;
  ariaLabel?: string;
  captureDrag?: boolean;
  disabled?: boolean;
  estatico?: boolean;
}

const VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
  vUv = vec2(x * 0.5 + 0.5, 0.5 - y * 0.5);
}
`;

// GLSL SDF de cápsula arredondada: controla face multicolorida acetinada e filete de borda separadamente
const FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform vec2 uPtr;
uniform float uTime;
uniform float uVar;      // 0 = cetim (face multicolorida), 1 = borda (face escura + anel shader)
uniform float uBordaMod; // 0 = fosca que acende perto do dedo, 1 = luz contínua baixa
uniform float uHover;    // 0..1
uniform float uPress;    // 0..1 decaimento suave pós-toque

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Paleta Spotify/Realiza: faixas largas e limpas de lima, amarelo solar, marfim quente e toque esmeralda
vec3 faixasMulticolor(vec2 uv, float t) {
  float diag = uv.x * 1.15 + uv.y * 0.32;
  float onda = sin(diag * 3.14159 - t * 0.55) * 0.5 + 0.5;
  float onda2 = sin(diag * 2.1 + t * 0.38 + 1.4) * 0.5 + 0.5;
  float faixaMarfim = exp(-pow(fract(diag * 0.55 - t * 0.095) - 0.5, 2.0) * 18.0);

  vec3 lima = vec3(0.624, 0.780, 0.263);     // #9FC743
  vec3 amarelo = vec3(1.000, 0.839, 0.200);  // #FFD633
  vec3 marfim = vec3(0.965, 0.945, 0.875);   // #F6F1DF
  vec3 menta = vec3(0.495, 0.765, 0.390);    // transição luminosa limpa

  vec3 col = mix(lima, amarelo, smoothstep(0.18, 0.82, onda));
  col = mix(col, menta, smoothstep(0.55, 0.96, onda2) * 0.32);
  col = mix(col, marfim, faixaMarfim * 0.68);
  return col;
}

void main() {
  vec2 uv = vUv;
  vec2 pxPos = (uv - 0.5) * uRes;
  vec2 halfSize = uRes * 0.5;
  float radius = min(halfSize.x, halfSize.y);

  // Distância assinada em pixels (0 exatamente na borda externa)
  float d = sdRoundedBox(pxPos, halfSize - vec2(1.0), max(1.0, radius - 1.0));
  float strokePx = uVar < 0.5 ? clamp(uRes.y * 0.055, 2.2, 3.6) : clamp(uRes.y * 0.033, 1.5, 2.3);
  float maskBorda = 1.0 - smoothstep(strokePx * 0.35, strokePx + 0.8, abs(d + strokePx * 0.45));

  // Posição do dedo/ponteiro em pixels para acender reflexo curto ao longo do perímetro
  vec2 ptrPx = (uPtr - 0.5) * uRes;
  float distPtr = length(pxPos - ptrPx) / max(uRes.x * 0.42, 48.0);
  float arcoToque = exp(-distPtr * distPtr * 2.4) * clamp(uHover * 0.95 + uPress * 1.15, 0.0, 1.2);

  // Reflexo contínuo bem baixo correndo devagar pelo perímetro (usado no modo "continua")
  float ang = atan(pxPos.y, pxPos.x);
  float sweepPerimetro = pow(0.5 + 0.5 * cos(ang - uTime * 1.35), 4.0);

  vec3 multi = faixasMulticolor(uv, uTime);
  float grao = (hash21(floor(uv * uRes)) - 0.5) * 0.081;

  vec3 col;
  float alpha = 1.0;

  if (uVar < 0.5) {
    // VARIANTE CETIM: faixas acetinadas largas sob texto escuro + filete escuro de 1-2px com reflexo ao toque
    vec3 face = multi;
    // Leve brilho acetinado acompanhando o toque sem mexer no rótulo
    face += vec3(1.0, 0.98, 0.90) * exp(-distPtr * distPtr * 3.8) * (0.09 * uHover + 0.14 * uPress);

    vec3 bordaBase = vec3(0.055, 0.115, 0.125); // filete escuro petróleo 1-2px
    float luzBorda = uBordaMod < 0.5
      ? arcoToque
      : clamp(0.32 * sweepPerimetro + arcoToque * 0.65, 0.0, 1.0);
    vec3 bordaFinal = mix(bordaBase, vec3(0.99, 0.97, 0.90), clamp(luzBorda * 0.92, 0.0, 1.0));

    col = mix(face, bordaFinal, maskBorda);
  } else {
    // O filete gira em um sentido e o reflexo interno volta pelo outro.
    float a = atan(uv.y - 0.5, uv.x - 0.5);
    float giro = 0.5 + 0.5 * cos(a - uTime * 0.78);
    float retorno = pow(0.5 + 0.5 * cos(a + uTime * 0.55 + 1.1), 3.0);
    float beira = 1.0 - smoothstep(0.0, 0.36, max(0.0, -d) / halfSize.y);
    vec3 centro = mix(vec3(.075,.101,.089), vec3(.131,.168,.136), 1.0 - uv.y);
    centro += vec3(.25,.27,.14) * beira * (0.10 + 0.56 * retorno + 0.21 * arcoToque);
    float brilho = uBordaMod < 0.5 ? 0.18 + 0.78 * arcoToque : 0.24 + 0.76 * giro;
    vec3 tintaAnel = mix(vec3(.65,.78,.45), vec3(1.0,.87,.47), giro);
    tintaAnel = mix(tintaAnel, vec3(.99,.98,.87), pow(giro, 9.0) * 0.72);
    col = mix(centro, mix(vec3(.23,.32,.26), tintaAnel, min(1.0, brilho)), maskBorda);
    grao *= .08 + .68 * beira;
  }

  // Recorte anti-aliased da borda externa da cápsula
  float fora = 1.0 - smoothstep(-0.6, 0.9, d);
  col = clamp(col + vec3(grao), 0.0, 1.0);
  fragColor = vec4(col * alpha * fora, alpha * fora);
}
`;

function subscribeReduced(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReduced(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const MOLA_BOTAO = {
  type: "spring" as const,
  stiffness: 420,
  damping: 22,
  mass: 0.8,
};

export function BotaoShader({
  children,
  variante = "cetim",
  borda = "toque",
  onClick,
  onRipple,
  className,
  ariaLabel,
  captureDrag = false,
  disabled = false,
  estatico = false,
}: BotaoShaderProps) {
  const reduzirMovimento = useSyncExternalStore(subscribeReduced, getReduced, () => false);
  const reduced = estatico || reduzirMovimento;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackCss, setFallbackCss] = useState(false);

  const ptrRef = useRef({ x: 0.5, y: 0.5, hover: 0, press: 0 });
  const varianteRef = useRef(variante);
  const bordaRef = useRef(borda);

  useEffect(() => {
    varianteRef.current = variante;
  }, [variante]);

  useEffect(() => {
    bordaRef.current = borda;
  }, [borda]);

  useEffect(() => {
    if (reduced || fallbackCss) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      queueMicrotask(() => setFallbackCss(true));
      return;
    }

    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    try {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!vs || !fs) throw new Error("Shader nulo");
      gl.shaderSource(vs, VS);
      gl.compileShader(vs);
      gl.shaderSource(fs, FS);
      gl.compileShader(fs);
      if (
        !gl.getShaderParameter(vs, gl.COMPILE_STATUS) ||
        !gl.getShaderParameter(fs, gl.COMPILE_STATUS)
      ) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        throw new Error("Erro shader botao");
      }
      program = gl.createProgram();
      if (!program) throw new Error("Programa nulo");
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error("Link falhou");
      }
      vao = gl.createVertexArray();
    } catch {
      if (program) gl.deleteProgram(program);
      queueMicrotask(() => setFallbackCss(true));
      return;
    }

    const uRes = gl.getUniformLocation(program, "uRes");
    const uPtr = gl.getUniformLocation(program, "uPtr");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uVar = gl.getUniformLocation(program, "uVar");
    const uBordaMod = gl.getUniformLocation(program, "uBordaMod");
    const uHover = gl.getUniformLocation(program, "uHover");
    const uPress = gl.getUniformLocation(program, "uPress");

    let disposed = false;
    let wPx = 220;
    let hPx = 52;

    const ajustar = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      wPx = Math.max(48, Math.round((rect.width || 220) * dpr));
      hPx = Math.max(36, Math.round((rect.height || 52) * dpr));
      if (canvas.width !== wPx || canvas.height !== hPx) {
        canvas.width = wPx;
        canvas.height = hPx;
      }
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    ro.observe(canvas);

    const inicio = performance.now();
    let rafId = 0;
    let hx = 0.5;
    let hy = 0.5;
    let hov = 0;

    let desenhou = -Infinity;
    const frame = (agora: number) => {
      if (disposed || !program || !vao) return;
      if (agora - desenhou < 1000 / 24 - 1 || document.hidden || canvas.clientWidth === 0) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      desenhou = agora;
      hx += (ptrRef.current.x - hx) * 0.2;
      hy += (ptrRef.current.y - hy) * 0.2;
      hov += (ptrRef.current.hover - hov) * 0.16;
      ptrRef.current.press *= 0.9;

      gl.viewport(0, 0, wPx, hPx);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform2f(uRes, wPx, hPx);
      gl.uniform2f(uPtr, hx, hy);
      gl.uniform1f(uTime, (agora - inicio) * 0.001);
      gl.uniform1f(uVar, varianteRef.current === "cetim" ? 0 : 1);
      gl.uniform1f(uBordaMod, bordaRef.current === "toque" ? 0 : 1);
      gl.uniform1f(uHover, hov);
      gl.uniform1f(uPress, ptrRef.current.press);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const onLost = (e: Event) => {
      e.preventDefault();
      setFallbackCss(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      if (vao) gl.deleteVertexArray(vao);
      if (program) gl.deleteProgram(program);
    };
  }, [reduced, fallbackCss]);

  const atualizarPtr = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ptrRef.current.x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    ptrRef.current.y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
  };

  const aoPressionar = (e: PointerEvent<HTMLButtonElement>) => {
    atualizarPtr(e);
    ptrRef.current.press = 1;
    onRipple?.(e.clientX, e.clientY, 0.9);
  };

  const ehCetim = variante === "cetim";

  return (
    <motion.button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      data-no-story-tap="true"
      data-capture-drag={captureDrag ? "true" : undefined}
      onClick={onClick}
      onPointerEnter={(e) => {
        ptrRef.current.hover = 1;
        atualizarPtr(e);
      }}
      onPointerLeave={() => {
        ptrRef.current.hover = 0;
      }}
      onPointerMove={atualizarPtr}
      onPointerDown={aoPressionar}
      whileHover={disabled || reduced ? undefined : { scale: 1.015 }}
      whileTap={disabled || reduced ? undefined : { scale: 0.975 }}
      transition={MOLA_BOTAO}
      className={cn(
        "relative isolate inline-flex items-center justify-center overflow-hidden rounded-full font-sans font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD633] focus-visible:ring-offset-2 focus-visible:ring-offset-[#102528] disabled:opacity-50",
        (reduced || fallbackCss) &&
          (ehCetim
            ? "border border-[#0F2427] bg-gradient-to-r from-[#9FC743] via-[#FFD633] to-[#F5F1DE]"
            : "border border-white/25 bg-[#11262A]/95"),
        ehCetim
          ? "text-[#141916] shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
          : "text-[#F8F6EE] shadow-[0_10px_28px_rgba(0,0,0,0.32)]",
        className,
      )}
    >
      {!reduced && !fallbackCss && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      {/* Rótulo permanece imóvel e nítido acima do shader */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </motion.button>
  );
}
