// Shader WGSL editorial da Retrospectiva — dois planos limpos (verde-petróleo ~2/3 e lima ~1/3)
// com pequeno recorte amarelo solar na revelação, faixa estreita de mistura,
// respiração calma (ciclo ~18s), cedência elástica da divisa ao toque (~0,4s) e grão fino de papel.
// Paridade matemática estrita com glsl.ts (std140: 10 x vec4f = 160 bytes).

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

// Cedência elástica da divisa em direção ao toque, assentando em ~0,42s (sem anéis espalhafatosos)
fn avaliar_empurrao(
  uv: vec2f,
  aspect: f32,
  seam_dir: vec2f,
  rip: vec4f
) -> vec2f {
  let forca = rip.w;
  let idade = rip.z;
  if (forca <= 0.001 || idade < 0.0 || idade > 1.1) {
    return vec2f(0.0);
  }
  let p = vec2f((uv.x - 0.5) * aspect, uv.y - 0.5);
  let c = vec2f((rip.x - 0.5) * aspect, rip.y - 0.5);
  let dist = length(p - c);
  // Curva elástica: sobe rápido no toque e assenta com leve retorno em ~0,42s
  let ataque = smoothstep(0.0, 0.06, idade);
  let decai = exp(-idade * 6.4) * cos(idade * 11.5);
  let amp = ataque * decai * forca;
  let influencia = exp(-dist * dist * 4.2);
  let desloca = dot(c - p, seam_dir) * 0.28 + 0.085;
  let brilho_local = exp(-dist * dist * 8.5) * exp(-idade * 5.8) * forca;
  return vec2f(desloca * amp * influencia, brilho_local);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4f {
  let res = max(u.params0.xy, vec2f(1.0, 1.0));
  let aspect = res.x / res.y;
  let uv = in.uv;
  let p = vec2f((uv.x - 0.5) * aspect, uv.y - 0.5);

  let ponteiro = vec2f((u.params0.z - 0.5) * aspect, u.params0.w - 0.5);
  let seed_vec = u.params1.zw;

  let cor_lima_in = u.lima_time.xyz;
  let time = u.lima_time.w;
  let cor_amarelo_in = u.amarelo_cena.xyz;
  let scene_p = clamp(u.amarelo_cena.w, 0.0, 3.0);
  let cor_prof_in = u.prof_comecando.xyz;
  let comecando = u.prof_comecando.w;

  let grao = u.motion.y;
  let intensidade = u.motion.z;
  let drag_v = u.motion.w;

  // Pesos suaves entre os 4 regimes visuais da narrativa (0=abertura/calmo, 1=revelação, 2=leitura, 3=cartaz)
  let w0 = max(0.0, 1.0 - abs(scene_p - 0.0));
  let w1 = max(0.0, 1.0 - abs(scene_p - 1.0));
  let w2 = max(0.0, 1.0 - abs(scene_p - 2.0));
  let w3 = max(0.0, 1.0 - abs(scene_p - 3.0));

  // Ciclo autônomo lento (~18s), quase parado nas cenas de leitura (w2)
  let calma = mix(1.0, 0.24, w2) * mix(1.0, 0.65, comecando);
  let ciclo = time * 0.349; // 2*PI / 18s
  let deriva = sin(ciclo + seed_vec.x * 0.3) * 0.028 * calma;
  let deriva_b = cos(ciclo * 0.85 + seed_vec.y * 0.25) * 0.022 * calma;

  // Ângulo limpo da divisa principal: dois terços verde-petróleo calmo (para texto) e um terço lima
  let ang = -0.38 * w0 + 0.24 * w1 - 0.18 * w2 + 0.34 * w3 + drag_v * 0.16;
  let seam_dir = vec2f(sin(ang), cos(ang));
  let seam_tan = vec2f(cos(ang), -sin(ang));

  // Cedência elástica nos últimos 4 toques
  let e0 = avaliar_empurrao(uv, aspect, seam_dir, u.ripple0);
  let e1 = avaliar_empurrao(uv, aspect, seam_dir, u.ripple1);
  let e2 = avaliar_empurrao(uv, aspect, seam_dir, u.ripple2);
  let e3 = avaliar_empurrao(uv, aspect, seam_dir, u.ripple3);
  let nudge_total = clamp(e0.x + e1.x + e2.x + e3.x, -0.14, 0.14);
  let touch_sheen = clamp(e0.y + e1.y + e2.y + e3.y, 0.0, 0.8);

  // Leve resposta ao ponteiro sem deixar o fundo agitado
  let ptr_proj = dot(ponteiro, seam_dir) * 0.075;

  // Curva orgânica MUITO sutil (uma única ondulação ampla, sem ruído turbulento/topográfico)
  let u_along = dot(p, seam_tan);
  let arco = sin(u_along * 2.15 + ciclo * 0.5 + seed_vec.x * 0.4) * 0.045
           + cos(u_along * 1.1 - ciclo * 0.35) * 0.024;

  // Posição da divisa: ~2/3 da área fica em verde-petróleo escuro e ~1/3 em lima vibrante
  let offset_base = 0.23 * w0 + 0.17 * w1 + 0.29 * w2 + 0.19 * w3;
  let d_seam = dot(p, seam_dir) - (offset_base + deriva + arco + ptr_proj + nudge_total + drag_v * 0.08);

  // Faixa estreita de mistura entre verde-petróleo e lima (nítida, editorial, nada borrada)
  let largura_faixa = 0.085 + 0.025 * w1;
  let mask_lima = smoothstep(-largura_faixa, largura_faixa, d_seam);

  // Pequeno recorte amarelo solar que abre nos momentos de revelação (w1) e clímax (w3)
  let ang_y = ang + 0.78;
  let y_dir = vec2f(sin(ang_y), cos(ang_y));
  let y_offset = 0.42 * w0 + 0.26 * w1 + 0.48 * w2 + 0.29 * w3;
  let d_yellow = dot(p, y_dir) - (y_offset + deriva_b - nudge_total * 0.55);
  let forca_amarelo = (0.28 * w0 + 0.92 * w1 + 0.18 * w2 + 0.72 * w3) * mix(1.0, 0.55, comecando);
  let mask_amarelo = smoothstep(-0.068, 0.068, d_yellow) * smoothstep(-0.18, 0.14, d_seam) * forca_amarelo;

  // Paleta calibrada em espaço linear:
  // Verde-petróleo profundo (#0F2528 -> #163439) calmo e nobre para segurar leitura
  let petroleo_escuro = cor_prof_in * 0.36 + vec3f(0.0022, 0.0075, 0.0086);
  let petroleo_medio = cor_prof_in * 0.72 + vec3f(0.0035, 0.0115, 0.0125);
  let grad_petroleo = clamp(0.5 - p.y * 0.45 + p.x * 0.2, 0.0, 1.0);
  let plano_petroleo = mix(petroleo_escuro, petroleo_medio, grad_petroleo);

  // Plano lima Realiza (#80AB2C -> #9FC743) contido com profundidade rica
  let lima_rico = cor_lima_in * (0.48 + 0.20 * intensidade);
  let lima_vivo = cor_lima_in * (0.76 + 0.18 * intensidade);
  let plano_lima = mix(lima_rico, lima_vivo, clamp(smoothstep(0.0, 0.42, d_seam), 0.0, 1.0));

  // Recorte amarelo solar (#FFD633) limpo e aquecido
  let plano_amarelo = cor_amarelo_in * (0.86 * intensidade);

  // Composição das 3 camadas limpas
  var col = mix(plano_petroleo, plano_lima, mask_lima);
  col = mix(col, plano_amarelo, clamp(mask_amarelo, 0.0, 0.92));

  // Sutil halo luminoso na própria divisa quando ela cede ao toque
  let seam_dist = d_seam / 0.09;
  let seam_edge = exp(-(seam_dist * seam_dist));
  col = col + mix(cor_lima_in, cor_amarelo_in, 0.5) * (seam_edge * touch_sheen * 0.20);

  // Vinheta suave nas bordas para profundidade editorial sem escurecer demais o lima
  let vig = 1.0 - smoothstep(0.45, 1.25, length(p * vec2f(0.88, 0.92)));
  col = col * (0.68 + 0.32 * vig);

  // Conversão linear -> sRGB + grão fino de papel fosco (assinatura tátil discreta)
  let col_srgb = pow(clamp(col, vec3f(0.00001), vec3f(1.0)), vec3f(0.45454545));
  let pixel_coord = floor(uv * res);
  let g_fine = hash21(pixel_coord + vec2f(seed_vec.x * 17.0, seed_vec.y * 23.0)) - 0.5;
  let grain_strength = (0.028 + 0.018 * seam_edge) * grao;
  let col_final = clamp(col_srgb + vec3f(g_fine * grain_strength), vec3f(0.0), vec3f(1.0));

  return vec4f(col_final, 1.0);
}
`;
