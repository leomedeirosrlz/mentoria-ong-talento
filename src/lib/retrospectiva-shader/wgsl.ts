// Vidro fosco e luz refratada. Mesmo campo óptico nas duas APIs.
export const RETRO_WGSL_SHADER = /* wgsl */ `
struct Uniforms {
  params0: vec4f,        // res.x, res.y, ponteiro.x, ponteiro.y
  params1: vec4f,        // ancora.x, ancora.y, seed_vec.x, seed_vec.y
  lima_time: vec4f,      // cor_lima.rgb, time
  amarelo_cena: vec4f,   // cor_amarelo.rgb, sceneProgress (0..3 contínuo)
  prof_comecando: vec4f, // cor_profundidade.rgb, comecando
  motion: vec4f,         // rotacao, grao, intensidade, deslocamentoVertical
  ripple0: vec4f,        // x, y, idadeSeg, forca (empurrão elástico na divisa)
  ripple1: vec4f,        // x, y, idadeSeg, forca
  ripple2: vec4f,        // x, y, idadeSeg, forca
  ripple3: vec4f,        // x, y, idadeSeg, forca
};

@group(0) @binding(0) var<uniform> u: Uniforms;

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

fn gauss(x: f32) -> f32 { return exp(-x * x); }

fn toque(uv: vec2f, r: vec4f) -> f32 {
  let d = (uv - r.xy) * vec2f(1.6, 1.0);
  return r.w * exp(-max(r.z, 0.0) * 4.8 - 9.0 * dot(d, d));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let uv = in.uv;
  // Duas faces curvas projetam luz nas margens. A separação entre a luz
  // difusa e o filete refratado dá espessura ao vidro e deixa o texto em repouso.
  let aspecto = clamp(u.params0.x / max(u.params0.y, 1.0), 0.70, 1.60);
  let tempo = u.lima_time.w * 0.30 + u.params1.z * 2.0;
  let capitulo = u.amarelo_cena.w;
  let impulso = toque(uv, u.ripple0) + toque(uv, u.ripple1) + toque(uv, u.ripple2) + toque(uv, u.ripple3);
  let mao = (u.params0.zw - vec2f(0.5)) * vec2f(0.105, 0.075);
  let plano = (uv - vec2f(0.5) - mao) * vec2f(aspecto, 1.0);
  let janela = max(0.0, 1.0 - abs(capitulo - 1.0));
  let prisma = max(0.0, 1.0 - abs(capitulo - 2.0));
  let eco = max(0.0, 1.0 - abs(capitulo - 3.0));
  let giro = prisma * 1.03 - janela * 0.22 + eco * 0.34;
  let p = vec2f(plano.x * cos(giro) - plano.y * sin(giro), plano.x * sin(giro) + plano.y * cos(giro));
  let x = p.x + (u.params1.x - 0.5) * 0.48;
  let y = p.y - u.motion.w * 0.06;
  let angulo = clamp(u.motion.x, -0.82, 0.82);
  let folego = sin(tempo) * 0.024;
  let foco = sin(x * (2.4 + capitulo * 0.55) - tempo * 0.60) * 0.028;
  let topo = -0.54 + (0.25 + folego) * gauss((x + 0.16) * (2.1 + capitulo * 0.32))
             + x * angulo + foco + janela * 0.085 * sin(x * 4.1);
  let base = 0.53 - (0.24 - folego) * gauss((x - 0.20) * (2.8 - capitulo * 0.24))
             - x * angulo * 0.60 + foco * 0.6;
  let a = y - topo + impulso * 0.035;
  let b = y - base - impulso * 0.04;
  let focoA = gauss((x + 0.23 + folego) * 1.9);
  let focoB = gauss((x - 0.19 - folego) * 2.3);
  let difusa = gauss(a / 0.115) * focoA * 0.72 + gauss(b / 0.105) * focoB * 0.87;
  let dobra = gauss((a - 0.048) / 0.025) * focoA * 0.54 + gauss((b + 0.052) / 0.034) * focoB * 0.77
              + eco * gauss((b + 0.135) / 0.024) * focoB * 0.48;
  let reflexo = gauss((a + 0.012) / 0.018) * focoA * 0.77 + gauss((b - 0.004) / 0.023) * focoB;
  let leitura = 0.36 + 0.64 * smoothstep(0.08, 0.32, length(p * vec2f(0.85, 1.0)));
  let energia = leitura * clamp(u.motion.z + impulso * 0.20, 0.48, 1.22);
  let vidro = u.prof_comecando.rgb * (0.88 + 0.2 * gauss(x * 1.8));
  let cor = mix(vidro, u.lima_time.rgb, clamp((difusa + dobra) * energia, 0.0, 1.0));
  let luz = mix(u.amarelo_cena.rgb, vec3f(1.0, 0.99, 0.96), 0.15);
  let refratada = mix(cor, luz, clamp(reflexo * energia, 0.0, 1.0));
  let srgb = max(1.055 * pow(max(refratada, vec3f(0.0001)), vec3f(1.0 / 2.4)) - vec3f(0.055), vec3f(0.0));
  let grao = hash21(floor(uv * u.params0.xy) + u.params1.zw * 19.0) - 0.5;
  let final_srgb = clamp(srgb + vec3f(grao * (0.055 + difusa * 0.035) * u.motion.y), vec3f(0.0), vec3f(1.0));

  return vec4f(final_srgb, 1.0);
}
`;
