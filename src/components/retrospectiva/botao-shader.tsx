"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { criarPrograma } from "@/components/destaques/programa-webgl";
import { GLSL_PRISMA_OPTICA, GLSL_PRISMA_RELOGIOS, GLSL_PRISMA_RUIDO } from "@/components/destaques/prisma-glsl";
import { cn } from "@/lib/utils";
import { useMovimentoReduzido } from "./use-movimento-reduzido";
import styles from "./botao-shader.module.css";

export type BotaoShaderVariante = "cetim" | "borda";
export type BotaoShaderBorda = "toque" | "continua";

interface BotaoShaderProps {
  children: ReactNode;
  variante?: BotaoShaderVariante;
  /** "toque" = borda fosca que acende um reflexo curto perto do dedo; "continua" = luz contínua no perímetro */
  borda?: BotaoShaderBorda;
  onClick?: () => void;
  onRipple?: (x: number, y: number, forca?: number) => void;
  className?: string;
  ariaLabel?: string;
  title?: string;
  captureDrag?: boolean;
  disabled?: boolean;
  estatico?: boolean;
  semHover?: boolean;
  /** Em listas longas (ex.: /duplas), desmonta o canvas WebGL2 fora da tela
   *  pra não estourar o limite de contextos do navegador. */
  liberarForaDaTela?: boolean;
}

const HALO_PX = 16;
// O prisma herda o relógio do banner sem aceleração extra: na cápsula a frente
// de luz percorre o perímetro menor em movimento calmo, sem correr.
const PRISMA_TIME_SCALE = 1.0;
// Cada pressão solta uma onda no material; cliques seguidos se sobrepõem em até 4 anéis.
const ONDAS_MAX = 4;
const ONDA_DURACAO_MS = 850;

const VS_CETIM = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
  vUv = vec2(x * 0.5 + 0.5, 0.5 - y * 0.5);
}
`;

const FS_CETIM = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform vec2 uPtr;
uniform float uTime;
uniform float uBordaMod;
uniform float uHover;
uniform float uPress;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 faixasMulticolor(vec2 uv, float t) {
  float diag = uv.x * 1.15 + uv.y * 0.32;
  float onda = sin(diag * 3.14159 - t * 0.55) * 0.5 + 0.5;
  float onda2 = sin(diag * 2.1 + t * 0.38 + 1.4) * 0.5 + 0.5;
  float faixaMarfim = exp(-pow(fract(diag * 0.55 - t * 0.095) - 0.5, 2.0) * 18.0);

  vec3 lima = vec3(0.624, 0.780, 0.263);
  vec3 amarelo = vec3(1.000, 0.839, 0.200);
  vec3 marfim = vec3(0.965, 0.945, 0.875);
  vec3 menta = vec3(0.495, 0.765, 0.390);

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

  float d = sdRoundedBox(pxPos, halfSize - vec2(1.0), max(1.0, radius - 1.0));
  float strokePx = clamp(uRes.y * 0.055, 2.2, 3.6);
  float maskBorda = 1.0 - smoothstep(strokePx * 0.35, strokePx + 0.8, abs(d + strokePx * 0.45));

  vec2 ptrPx = (uPtr - 0.5) * uRes;
  float distPtr = length(pxPos - ptrPx) / max(uRes.x * 0.42, 48.0);
  float arcoToque = exp(-distPtr * distPtr * 2.4) * clamp(uHover * 0.95 + uPress * 1.15, 0.0, 1.2);

  float ang = atan(pxPos.y, pxPos.x);
  float sweepPerimetro = pow(0.5 + 0.5 * cos(ang - uTime * 1.35), 4.0);

  vec3 face = faixasMulticolor(uv, uTime);
  face += vec3(1.0, 0.98, 0.90) * exp(-distPtr * distPtr * 3.8) * (0.09 * uHover + 0.14 * uPress);

  vec3 bordaBase = vec3(0.055, 0.115, 0.125);
  float luzBorda = uBordaMod < 0.5
    ? arcoToque
    : clamp(0.32 * sweepPerimetro + arcoToque * 0.65, 0.0, 1.0);
  vec3 bordaFinal = mix(bordaBase, vec3(0.99, 0.97, 0.90), clamp(luzBorda * 0.92, 0.0, 1.0));

  vec3 col = mix(face, bordaFinal, maskBorda);
  float grao = (hash21(floor(uv * uRes)) - 0.5) * 0.081;
  float fora = 1.0 - smoothstep(-0.6, 0.9, d);
  col = clamp(col + vec3(grao), 0.0, 1.0);
  fragColor = vec4(col * fora, fora);
}
`;

const VS_PRISMA = `#version 300 es
precision highp float;

uniform vec4 uCaixa; // largura, altura, margem do halo e raio da cápsula, em CSS px
uniform float uTime;
uniform float uSeed;

out vec2 vPonto;
flat out vec3 vRelogios;
flat out vec3 vDesvios;
flat out vec3 vFaseOptica;
flat out float vGiro;
${GLSL_PRISMA_RUIDO}
${GLSL_PRISMA_RELOGIOS}

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
  vPonto = vec2(x, -y) * (uCaixa.xy * 0.5);

  prismaRelogios(uTime, uSeed, vRelogios, vDesvios, vFaseOptica, vGiro);
}
`;

// Espelha a dispersão de Cauchy e a parametrização por arco de prisma-retrospectiva.ts na cápsula do botão.
const FS_PRISMA = `#version 300 es
precision highp float;

uniform vec4 uCaixa;
uniform vec2 uPtr;
uniform float uBordaMod;
uniform float uHover;
uniform float uPress;
uniform sampler2D uIluminacao;
uniform vec4 uOnda0; // x, y em px a partir do centro, progresso 0..1 e flag de onda ativa
uniform vec4 uOnda1;
uniform vec4 uOnda2;
uniform vec4 uOnda3;

in vec2 vPonto;
flat in vec3 vRelogios;
flat in vec3 vDesvios;
flat in vec3 vFaseOptica;
flat in float vGiro;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

${GLSL_PRISMA_OPTICA}

// Anel que sai do ponto tocado. crista = fio de luz na frente da onda;
// desvio = deslocamento assinado do espectro (a frente "dobra" o material).
void anelOnda(vec4 o, vec2 p, vec2 metade, inout float crista, inout float desvio) {
  if (o.w < .5) return;
  float t = o.z;
  float raio = (1. - pow(1. - t, 3.)) * length(abs(o.xy) + metade);
  float x = length(p - o.xy) - raio;
  float vida = pow(1. - t, 1.7) * smoothstep(0., .05, t);
  float largo = 6. + 10. * t;
  float fino = 1.5 + 1.6 * t;
  crista += exp(-.5 * x * x / (fino * fino)) * vida;
  desvio += -x / largo * exp(-.5 * x * x / (largo * largo)) * vida;
}

void main() {
  vec2 metade = uCaixa.xy * .5 - uCaixa.z - .8;
  float raio = min(uCaixa.w - .8, min(metade.x, metade.y));
  vec2 q = abs(vPonto) - metade + raio;
  vec2 canto = max(q, 0.);
  float d = length(canto) + min(max(q.x, q.y), 0.) - raio;
  float pixel = max(.40, fwidth(d));
  if (d > uCaixa.z + .8) { fragColor = vec4(0.); return; }

  float dentro = 1. - smoothstep(-.5 * pixel, .5 * pixel, d);
  float yNorm = clamp(vPonto.y / max(1., metade.y + .8) * .5 + .5, 0., 1.);
  vec3 centro = mix(vec3(.075, .105, .092), vec3(.132, .172, .138), 1. - yNorm);
  float grao = (hash21(floor(vPonto + uCaixa.xy * .5)) - .5) * .081;

  float crista = 0.;
  float desvio = 0.;
  if (uOnda0.w + uOnda1.w + uOnda2.w + uOnda3.w > .5) {
    anelOnda(uOnda0, vPonto, metade, crista, desvio);
    anelOnda(uOnda1, vPonto, metade, crista, desvio);
    anelOnda(uOnda2, vPonto, metade, crista, desvio);
    anelOnda(uOnda3, vPonto, metade, crista, desvio);
    crista = min(crista, 1.2);
  }
  vec3 brilhoOnda = vec3(.98, .95, .84) * crista * .27;

  // O miolo escuro da cápsula dispensa amostragem do mapa de espectro.
  if (d < -9.5) {
    vec3 face = clamp(centro + brilhoOnda + vec3(grao * .12), 0., 1.);
    fragColor = vec4(face * dentro, dentro);
    return;
  }

  vec2 sinais = vec2(vPonto.x < 0. ? -1. : 1., vPonto.y < 0. ? -1. : 1.);
  vec2 fora = (length(canto) > .001 ? normalize(canto) : (q.x > q.y ? vec2(1., 0.) : vec2(0., 1.))) * sinais;
  vec2 tangente = vec2(-fora.y, fora.x);

  const float PI = 3.14159265;
  vec2 reto = metade - raio;
  float quarto = reto.x + reto.y + .5 * PI * raio;
  float a = arcoPrisma(vPonto, q, canto, reto, raio, quarto);

  vec2 ptrPonto = (uPtr - .5) * max(vec2(1.), uCaixa.xy - 2. * uCaixa.z);
  float distPtr = length(vPonto - ptrPonto) / max((uCaixa.x - 2. * uCaixa.z) * .42, 48.);
  float arcoToque = exp(-distPtr * distPtr * 2.4) * clamp(uHover * .95 + uPress * 1.15, 0., 1.2);

  float faceta = .15 * sin(3. * a + vFaseOptica.g) + .065 * sin(5. * a - vFaseOptica.b);
  float bisel = .64 + .26 * clamp(d, -1., 1.);
  vec3 normal = normalize(vec3((fora + tangente * faceta) * bisel, .78));
  vec3 incidente = normalize(vec3(.31, -.24, -1.));
  vec3 angulo = a + vGiro + vDesvios + .32 * vec3(
    refratar(.650, incidente, normal, tangente),
    refratar(.535, incidente, normal, tangente),
    refratar(.455, incidente, normal, tangente)
  );

  vec3 onda = 4. * a + vFaseOptica;
  vec3 dobra = 7. * a - .63 * vFaseOptica;
  angulo += .080 * sin(onda) + .035 * sin(dobra);
  angulo += desvio * vec3(.78, 1., 1.22) * .46;
  vec3 foco = inversesqrt(max(vec3(.26), abs(1. + .32 * cos(onda) + .245 * cos(dobra))));
  vec3 u = angulo / (2. * PI);
  float fresnel = .044 + .956 * pow(1. - clamp(dot(-incidente, normal), 0., 1.), 5.);
  vec3 direto = luzIncidente(uIluminacao, u, vRelogios, 0.);
  vec3 refletido = luzIncidente(uIluminacao, u + .021 + .014 * faceta, vRelogios + .012, .65);
  vec3 espectro = (.94 + .19 * foco) * direto + (.15 + .37 * fresnel) * refletido;
  float ganho = mix(.28 + .95 * arcoToque, 1. + .75 * arcoToque, uBordaMod);
  espectro *= ganho * (1. + 1.2 * crista);

  vec3 energia = vec3(
    dot(espectro, vec3(.976, .020, .004)),
    dot(espectro, vec3(.018, .963, .019)),
    dot(espectro, vec3(.004, .025, .971))
  );
  vec3 linear = 1. - exp(-energia);
  vec3 tinta = paraTela(linear);

  float espessura = .75 + .3 * (.5 + .5 * fora.y);
  float fio = 1. - smoothstep(espessura - .5 * pixel, espessura + .5 * pixel, abs(d));
  float foraDoFio = max(d, 0.);
  float pico = max(linear.r, max(linear.g, linear.b));
  float halo = (.50 * exp(-foraDoFio / 2.7) + .32 * exp(-.5 * foraDoFio * foraDoFio / 32.))
             * (.25 + .75 * pico) * smoothstep(-1.8, -.45, d) * (1. - smoothstep(7., uCaixa.z + .8, foraDoFio));
  halo *= 1. + 1.1 * min(crista, 1.);
  halo *= mix(.22 + .78 * clamp(arcoToque, 0., 1.), .72 + .55 * clamp(arcoToque, 0., 1.), uBordaMod);

  // No perímetro curto da cápsula o mip da difusão dispara e o halo vira uma
  // névoa branca; o teto menor preserva o matiz espectral do brilho do banner.
  float difusao = clamp(log2(1. + (2. + 2. * foraDoFio) * 256. / (4. * quarto)), 0., 2.4);
  vec3 luzDifusa = paraTela(1. - exp(-1.28 * ganho * luzIncidente(uIluminacao, u, vRelogios, difusao)));

  float beira = exp(-max(0., -d) / 4.5) * smoothstep(-10., -1., d);
  centro += linear * beira * (.20 + .26 * arcoToque) + grao * (.12 + .65 * beira) + brilhoOnda;

  float prismaA = fio + (1. - fio) * halo;
  vec3 prismaRgb = tinta * fio + luzDifusa * (1. - fio) * halo;
  float outA = prismaA + dentro * (1. - prismaA);
  vec3 outRgb = prismaRgb + clamp(centro, 0., 1.) * dentro * (1. - prismaA);
  fragColor = vec4(outRgb, outA);
}
`;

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
  title,
  captureDrag = false,
  disabled = false,
  estatico = false,
  semHover = false,
  liberarForaDaTela = false,
}: BotaoShaderProps) {
  const reduzirMovimento = useMovimentoReduzido();
  const reduced = estatico || reduzirMovimento;
  const ehCetim = variante === "cetim";
  const botaoRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackCss, setFallbackCss] = useState(false);
  const [prismaVivo, setPrismaVivo] = useState(false);
  const [emTela, setEmTela] = useState(true);

  const ptrRef = useRef({ x: 0.5, y: 0.5, hover: 0, press: 0 });
  const bordaRef = useRef(borda);
  const ondasRef = useRef(
    Array.from({ length: ONDAS_MAX }, () => ({ x: 0.5, y: 0.5, t0: -Infinity })),
  );

  useEffect(() => {
    bordaRef.current = borda;
  }, [borda]);

  useEffect(() => {
    if (!liberarForaDaTela || reduced || fallbackCss) return;
    const alvo = botaoRef.current;
    if (!alvo || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const intersecta = entries.some((entry) => entry.isIntersecting);
        setEmTela(intersecta);
        if (!intersecta) setPrismaVivo(false);
      },
      { rootMargin: "120px 0px", threshold: 0.01 },
    );
    io.observe(alvo);
    return () => io.disconnect();
  }, [liberarForaDaTela, reduced, fallbackCss]);

  const precisaCanvas = !reduced && !fallbackCss && (!liberarForaDaTela || emTela);

  useEffect(() => {
    if (!precisaCanvas) {
      queueMicrotask(() => setPrismaVivo(false));
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      powerPreference: ehCetim ? "high-performance" : "low-power",
    });
    if (!gl) {
      queueMicrotask(() => setFallbackCss(true));
      return;
    }

    const program = criarPrograma(
      gl,
      ehCetim ? VS_CETIM : VS_PRISMA,
      ehCetim ? FS_CETIM : FS_PRISMA,
    );
    if (!program) {
      queueMicrotask(() => setFallbackCss(true));
      return;
    }
    const vao = gl.createVertexArray();
    if (!vao) {
      gl.deleteProgram(program);
      queueMicrotask(() => setFallbackCss(true));
      return;
    }

    let textura: WebGLTexture | null = null;
    let mapaPronto = ehCetim;
    const mapa = ehCetim ? null : new Image();
    let disposed = false;

    if (!ehCetim && mapa) {
      textura = gl.createTexture();
      if (!textura) {
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
        queueMicrotask(() => setFallbackCss(true));
        return;
      }
      gl.bindTexture(gl.TEXTURE_2D, textura);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

      const carregarMapa = () => {
        if (disposed || !textura || !mapa.naturalWidth) return;
        try {
          gl.bindTexture(gl.TEXTURE_2D, textura);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mapa);
          gl.generateMipmap(gl.TEXTURE_2D);
          mapaPronto = true;
        } catch {
          setFallbackCss(true);
        }
      };

      mapa.onload = carregarMapa;
      mapa.onerror = () => {
        if (!disposed) setFallbackCss(true);
      };
      mapa.src = "/banners/retrospectiva-espectro.png";
      if (mapa.complete && mapa.naturalWidth) carregarMapa();
    }

    const uRes = ehCetim ? gl.getUniformLocation(program, "uRes") : null;
    const uCaixa = ehCetim ? null : gl.getUniformLocation(program, "uCaixa");
    const uSeed = ehCetim ? null : gl.getUniformLocation(program, "uSeed");
    const uIluminacao = ehCetim ? null : gl.getUniformLocation(program, "uIluminacao");
    const uPtr = gl.getUniformLocation(program, "uPtr");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uBordaMod = gl.getUniformLocation(program, "uBordaMod");
    const uHover = gl.getUniformLocation(program, "uHover");
    const uPress = gl.getUniformLocation(program, "uPress");
    const uOndas = ehCetim
      ? []
      : Array.from({ length: ONDAS_MAX }, (_, i) => gl.getUniformLocation(program, `uOnda${i}`));

    if (!ehCetim) {
      gl.useProgram(program);
      gl.uniform1f(uSeed, Math.random() * 2048);
      gl.uniform1i(uIluminacao, 0);
    }

    let raioBorda = 0;
    let wCss = 0;
    let hCss = 0;
    let wPx = 0;
    let hPx = 0;
    let pintado = false;

    const ajustar = () => {
      const largura = canvas.clientWidth;
      const altura = canvas.clientHeight;
      if (!largura || !altura) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      wCss = largura;
      hCss = altura;
      // A borda desenhada segue os cantos do botão, inclusive no cartaz.
      const raio = canvas.parentElement
        ? getComputedStyle(canvas.parentElement).borderTopLeftRadius
        : "";
      const maximo = Math.max(1, (hCss - 2 * HALO_PX) * 0.5);
      raioBorda = raio.endsWith("px") ? Math.min(maximo, parseFloat(raio)) : maximo;
      wPx = Math.max(48, Math.round(largura * dpr));
      hPx = Math.max(36, Math.round(altura * dpr));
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
    let visivel = true;

    const frame = (agora: number) => {
      if (disposed) return;
      if (!visivel) {
        rafId = 0;
        return;
      }
      // Com onda no ar o botão sobe a 60 fps; sem ela volta ao ritmo calmo de 30.
      const ondaNoAr = !ehCetim && ondasRef.current.some((o) => agora - o.t0 < ONDA_DURACAO_MS);
      if (
        !mapaPronto ||
        !wCss ||
        !hCss ||
        agora - desenhou < (ondaNoAr ? 1000 / 60 : 1000 / 30) - 1 ||
        document.hidden
      ) {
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

      if (ehCetim) {
        gl.uniform2f(uRes, wPx, hPx);
      } else {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textura);
        gl.uniform4f(uCaixa, wCss, hCss, HALO_PX, raioBorda);
        const larguraUtil = Math.max(1, wCss - 2 * HALO_PX);
        const alturaUtil = Math.max(1, hCss - 2 * HALO_PX);
        ondasRef.current.forEach((o, i) => {
          const idade = Math.max(0, agora - o.t0);
          const ativa = idade < ONDA_DURACAO_MS;
          gl.uniform4f(
            uOndas[i],
            (o.x - 0.5) * larguraUtil,
            (o.y - 0.5) * alturaUtil,
            ativa ? idade / ONDA_DURACAO_MS : 1,
            ativa ? 1 : 0,
          );
        });
      }
      gl.uniform2f(uPtr, hx, hy);
      const t = (agora - inicio) * 0.001;
      gl.uniform1f(uTime, ehCetim ? t : t * PRISMA_TIME_SCALE);
      gl.uniform1f(uBordaMod, bordaRef.current === "toque" ? 0 : 1);
      gl.uniform1f(uHover, hov);
      gl.uniform1f(uPress, ptrRef.current.press);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!ehCetim && !pintado) {
        pintado = true;
        setPrismaVivo(true);
      }
      rafId = requestAnimationFrame(frame);
    };

    const agendar = () => {
      if (!disposed && visivel && !rafId) {
        rafId = requestAnimationFrame(frame);
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          const intersecta = entries.some((entry) => entry.isIntersecting);
          visivel = intersecta;
          if (intersecta) {
            agendar();
          } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0.01 },
      );
      io.observe(canvas);
    }

    rafId = requestAnimationFrame(frame);

    const onLost = (e: Event) => {
      e.preventDefault();
      setPrismaVivo(false);
      setFallbackCss(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      io?.disconnect();
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      if (mapa) {
        mapa.onload = null;
        mapa.onerror = null;
      }
      if (textura) gl.deleteTexture(textura);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      // Só libera o contexto se o canvas saiu do DOM: o Strict Mode (e qualquer
      // nova execução do efeito) reaproveita o mesmo canvas, e um contexto perdido
      // não compila mais nada.
      setTimeout(() => {
        if (!canvas.isConnected) gl.getExtension?.("WEBGL_lose_context")?.loseContext();
      }, 0);
    };
  }, [precisaCanvas, ehCetim]);

  const atualizarPtr = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ptrRef.current.x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    ptrRef.current.y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
  };

  // Reaproveita a onda mais antiga: as recentes seguem seu curso sem reiniciar.
  const soltarOnda = (x: number, y: number) => {
    const ondas = ondasRef.current;
    let alvo = ondas[0];
    for (const o of ondas) if (o.t0 < alvo.t0) alvo = o;
    alvo.x = x;
    alvo.y = y;
    alvo.t0 = performance.now();
  };

  const aoPressionar = (e: PointerEvent<HTMLButtonElement>) => {
    atualizarPtr(e);
    ptrRef.current.press = 1;
    soltarOnda(ptrRef.current.x, ptrRef.current.y);
    onRipple?.(e.clientX, e.clientY, 0.9);
  };

  const estadoPrisma = !ehCetim ? (prismaVivo ? "vivo" : "impresso") : undefined;

  return (
    <motion.button
      ref={botaoRef}
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      data-no-story-tap="true"
      data-capture-drag={captureDrag ? "true" : undefined}
      data-prisma={estadoPrisma}
      data-borda={!ehCetim ? borda : undefined}
      data-sem-hover={semHover ? "true" : undefined}
      onClick={onClick}
      onPointerEnter={
        semHover
          ? undefined
          : (e) => {
              if (e.pointerType === "touch") return;
              ptrRef.current.hover = 1;
              atualizarPtr(e);
            }
      }
      onPointerLeave={
        semHover
          ? undefined
          : (e) => {
              if (e.pointerType === "touch") return;
              ptrRef.current.hover = 0;
            }
      }
      onPointerMove={
        semHover
          ? undefined
          : (e) => {
              if (e.pointerType === "touch") return;
              atualizarPtr(e);
            }
      }
      onPointerDown={aoPressionar}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) soltarOnda(0.5, 0.5);
      }}
      whileHover={disabled || reduced || semHover ? undefined : { scale: 1.015 }}
      whileTap={disabled || reduced ? undefined : { scale: 0.975 }}
      transition={MOLA_BOTAO}
      className={cn(
        "relative isolate inline-flex items-center justify-center rounded-full font-sans font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD633] focus-visible:ring-offset-2 focus-visible:ring-offset-[#102528] disabled:opacity-50",
        ehCetim ? "overflow-hidden" : cn("overflow-visible", styles.prismaBotao),
        ehCetim && (reduced || fallbackCss) &&
          "border border-[#0F2427] bg-gradient-to-r from-[#9FC743] via-[#FFD633] to-[#F5F1DE]",
        ehCetim
          ? "text-[#141916] shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
          : "text-[#F8F6EE] shadow-[0_10px_28px_rgba(0,0,0,0.32)]",
        className,
      )}
    >
      {!ehCetim && (
        <>
          <span aria-hidden="true" className={styles.prismaHalo} />
          <span aria-hidden="true" className={styles.prismaBorda} />
          <span aria-hidden="true" className={styles.prismaFace} />
        </>
      )}
      {precisaCanvas && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={
            ehCetim
              ? "pointer-events-none absolute inset-0 h-full w-full"
              : styles.prismaCanvas
          }
        />
      )}
      {/* Rótulo permanece imóvel e nítido acima do shader */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </motion.button>
  );
}
