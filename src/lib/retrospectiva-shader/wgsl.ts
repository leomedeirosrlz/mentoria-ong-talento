import { GRADE_ATLAS, LADO_CHAPA, MARGEM_ATLAS, ORDEM_MATRIZES, vetoresDaMatriz } from "./matrizes";

// Vidro fosco e luz refratada. Mesmo campo óptico nas duas APIs.
export const RETRO_WGSL_SHADER = /* wgsl */ `
struct Uniforms {
  params0: vec4f,        // res.x, res.y, ponteiro.x, ponteiro.y
  params1: vec4f,        // ancora.x, ancora.y, seed_vec.x, seed_vec.y
  lima_time: vec4f,      // cor_lima.rgb, time
  amarelo_cena: vec4f,   // cor_amarelo.rgb, sceneProgress (origem da composição)
  prof_comecando: vec4f, // cor_profundidade.rgb, comecando
  motion: vec4f,         // rotacao, grao, intensidade, deslocamentoVertical
  ripple0: vec4f,        // x, y, idadeSeg, forca (empurrão elástico na divisa)
  ripple1: vec4f,        // x, y, idadeSeg, forca
  ripple2: vec4f,        // x, y, idadeSeg, forca
  ripple3: vec4f,        // x, y, idadeSeg, forca
  passagem: vec4f,       // destino, fração, sentido
  banhoAntes: vec4f,
  luzAntes: vec4f,
  papelAntes: vec4f,
  entradaBanho: vec4f,
  entradaLuz: vec4f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;

@group(0) @binding(1) var chapas: texture_2d<f32>;
@group(0) @binding(2) var filtro: sampler;

struct VsOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  let x = f32((vid & 1u) << 2u) - 1.0;
  let y = f32((vid & 2u) << 1u) - 1.0;
  var out: VsOut;
  out.position = vec4f(x, y, 0.0, 1.0);
  out.uv = vec2f(x * 0.5 + 0.5, 0.5 - y * 0.5);
  return out;
}

// Hash determinístico sem sin() para máxima paridade WGSL x GLSL entre GPUs
fn hash21(p_in: vec2f) -> f32 {
  var p = fract(p_in * vec2f(123.34, 456.21));
  p = p + dot(p, p + vec2f(45.32, 45.32));
  return fract(p.x * p.y);
}

const N: i32 = ${ORDEM_MATRIZES.length};
const pivos = array<vec2f, ${ORDEM_MATRIZES.length}>(${vetoresDaMatriz("pivo", "vec2f")});
const movimentos = array<vec4f, ${ORDEM_MATRIZES.length}>(${vetoresDaMatriz("movimento", "vec4f")});

fn localDaChapa(uv: vec2f, id: i32, camada: f32, t: f32, mao: vec2f) -> vec2f {
  let pivot = pivos[id];
  let m = movimentos[id];
  let razao = clamp(u.params0.x / max(1.0, u.params0.y), 0.39, 2.5);
  let circular = select(0.06, 0.36, id == 0 || id == 5 || id == 7);
  let aspecto = pow(razao, circular);
  var p = (uv - pivot) * vec2f(aspecto, 1.0 / aspecto);
  let largura = smoothstep(1.0, 1.77, razao);
  p = mix(p, (uv - vec2f(0.5)) * vec2f(1.12, 1.1) + vec2f(0.5) - pivot, largura);
  let fase = t + camada * 0.48;
  let ang = m.z * sin(fase) + u.motion.x * 0.04;
  p = vec2f(p.x * cos(ang) - p.y * sin(ang), p.x * sin(ang) + p.y * cos(ang));
  p.y *= 1.0 + m.w * sin(fase);
  p += m.xy * vec2f(sin(fase), cos(fase)) + mao * (0.66 + camada * 0.43);
  if (id == 3) { p.y += 0.048 * sin(p.x * 10.0 + t * 1.6); }
  if (id == 1 || id == 6) { p.x += p.y * sin(fase) * 0.07; }
  p += pivot + (u.params1.xy - vec2f(0.5)) * 0.030;
  let grid = vec2f(${GRADE_ATLAS[0]}.0, ${GRADE_ATLAS[1]}.0);
  let cell = vec2f(f32(id % ${GRADE_ATLAS[0]}), f32(id / ${GRADE_ATLAS[0]}));
  let tile = (p + vec2f(${MARGEM_ATLAS})) / ${1 + 2 * MARGEM_ATLAS};
  return (cell + clamp(tile, vec2f(${0.5 / LADO_CHAPA}), vec2f(${1 - 0.5 / LADO_CHAPA}))) / grid;
}

fn inverterEntrada(uv: vec2f, pose: vec4f) -> vec2f {
  let p = uv - vec2f(0.5) - pose.xy;
  return vec2f(dot(p, pose.zw), dot(p, vec2f(-pose.w, pose.z))) + vec2f(0.5);
}

fn relevo(uv: vec2f, indice: f32, t: f32, mao: vec2f, entrando: bool) -> vec2f {
  let id = clamp(i32(indice + 0.5), 0, N - 1);
  var uvBanho = uv;
  var uvLuz = uv;
  if (entrando && u.passagem.w < 1.0) {
    uvBanho = inverterEntrada(uv, u.entradaBanho);
    uvLuz = inverterEntrada(uv, u.entradaLuz);
  }
  let banho = textureSampleLevel(chapas, filtro, localDaChapa(uvBanho, id, 0.0, t, mao), 0.0).r;
  let luz = textureSampleLevel(chapas, filtro, localDaChapa(uvLuz, id, 1.0, t, mao), 0.0).g;
  return vec2f(banho, luz);
}

fn toque(uv: vec2f, r: vec4f) -> f32 {
  if (r.w == 0.0 || r.z > 2.0) { return 0.0; }
  let d = (uv - r.xy) * vec2f(1.4, 1.0);
  return r.w * exp(-max(r.z, 0.0) * 4.0 - 9.0 * dot(d, d));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  let t = u.lima_time.w * 0.34 + u.params1.z * 0.24;
  let impulso = toque(uv, u.ripple0) + toque(uv, u.ripple1) + toque(uv, u.ripple2) + toque(uv, u.ripple3);
  var mao = (u.params0.zw - vec2f(0.5)) * vec2f(0.065, 0.048);
  mao.y += u.motion.w * 0.045 + impulso * 0.026;
  var campos = relevo(uv, u.passagem.x, t, mao, true);
  var mistura = 1.0;
  if (u.passagem.y < 1.0) {
    let eixo = 0.88 * uv.y + 0.12 * uv.x + 0.025 * sin(uv.x * 3.14159);
    let posicao = select(eixo, 1.0 - eixo, u.passagem.z > 0.0);
    let frente = mix(-0.22, 1.22, smoothstep(0.0, 1.0, u.passagem.y));
    mistura = 1.0 - smoothstep(frente - 0.16, frente + 0.16, posicao);
    campos = mix(relevo(uv, u.amarelo_cena.w, t, mao, false), campos, mistura);
  }
  let largura = smoothstep(1.0, 1.77, u.params0.x / max(u.params0.y, 1.0));
  let leitura = mix(mix(0.28, 0.085, largura), 1.0, smoothstep(0.14, 0.48, length((uv - vec2f(0.5)) * vec2f(1.15, 1.0))));
  let veio = smoothstep(0.08, 0.45, campos.x) * (1.0 - smoothstep(0.46, 0.92, campos.x));
  let lampada = 0.5 + 0.5 * sin(uv.x * 5.7 - uv.y * 3.9 + t * 0.68);
  let banho = clamp(campos.x * (0.45 + 0.52 * lampada) * leitura * u.motion.z, 0.0, 1.0);
  let luz = clamp((campos.y * (0.73 + 0.26 * lampada) + veio * 0.31) * leitura * u.motion.z, 0.0, 1.0);
  let papel = mix(u.papelAntes.rgb, u.prof_comecando.rgb, mistura);
  let difusa = mix(u.banhoAntes.rgb, u.lima_time.rgb, mistura);
  let reflexo = mix(u.luzAntes.rgb, u.amarelo_cena.rgb, mistura);
  let linear = mix(mix(papel, difusa, banho), reflexo, luz);
  let srgb = max(1.055 * pow(max(linear, vec3f(0.0001)), vec3f(1.0 / 2.4)) - vec3f(0.055), vec3f(0.0));
  let grao = hash21(floor(uv * u.params0.xy) + u.params1.zw * 19.0) - 0.5;
  return vec4f(clamp(srgb + vec3f(grao * (0.045 + veio * 0.04) * u.motion.y), vec3f(0.0), vec3f(1.0)), 1.0);
}
`;
