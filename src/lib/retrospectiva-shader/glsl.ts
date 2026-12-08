// Shader GLSL ES 3.00 (WebGL 2) — gêmeo matemático estrito de wgsl.ts.
// Dois planos editoriais (verde-petróleo ~2/3 e lima ~1/3) + recorte amarelo na revelação,
// faixa estreita de mistura, respiração calma (~18s), cedência elástica ao toque (~0,4s) e grão fino.

export const RETRO_GLSL_VERTEX = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  gl_Position = vec4(x, y, 0.0, 1.0);
  v_uv = vec2(x * 0.5 + 0.5, 0.5 - y * 0.5);
}
`;

export const RETRO_GLSL_FRAGMENT = `#version 300 es
precision highp float;

layout(std140) uniform Uniforms {
  vec4 params0;        // res.x, res.y, ponteiro.x, ponteiro.y
  vec4 params1;        // ancora.x, ancora.y, seed_vec.x, seed_vec.y
  vec4 lima_time;      // cor_lima.rgb, time
  vec4 amarelo_cena;   // cor_amarelo.rgb, sceneProgress (0..3 contínuo)
  vec4 prof_comecando; // cor_profundidade.rgb, comecando
  vec4 motion;         // rotacao, grao, intensidade, deslocamentoVertical
  vec4 ripple0;        // x, y, idadeSeg, forca
  vec4 ripple1;        // x, y, idadeSeg, forca
  vec4 ripple2;        // x, y, idadeSeg, forca
  vec4 ripple3;        // x, y, idadeSeg, forca
};

in vec2 v_uv;
out vec4 fragColor;

float hash21(vec2 p_in) {
  vec2 p = fract(p_in * vec2(123.34, 456.21));
  p = p + dot(p, p + vec2(45.32, 45.32));
  return fract(p.x * p.y);
}

vec2 avaliar_empurrao(vec2 uv, float aspect, vec2 seam_dir, vec4 rip) {
  float forca = rip.w;
  float idade = rip.z;
  if (forca <= 0.001 || idade < 0.0 || idade > 1.1) {
    return vec2(0.0);
  }
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 c = vec2((rip.x - 0.5) * aspect, rip.y - 0.5);
  float dist = length(p - c);
  float ataque = smoothstep(0.0, 0.06, idade);
  float decai = exp(-idade * 6.4) * cos(idade * 11.5);
  float amp = ataque * decai * forca;
  float influencia = exp(-dist * dist * 4.2);
  float desloca = dot(c - p, seam_dir) * 0.28 + 0.085;
  float brilho_local = exp(-dist * dist * 8.5) * exp(-idade * 5.8) * forca;
  return vec2(desloca * amp * influencia, brilho_local);
}

void main() {
  vec2 res = max(params0.xy, vec2(1.0, 1.0));
  float aspect = res.x / res.y;
  vec2 uv = v_uv;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  vec2 ponteiro = vec2((params0.z - 0.5) * aspect, params0.w - 0.5);
  vec2 seed_vec = params1.zw;

  vec3 cor_lima_in = lima_time.xyz;
  float time = lima_time.w;
  vec3 cor_amarelo_in = amarelo_cena.xyz;
  float scene_p = clamp(amarelo_cena.w, 0.0, 3.0);
  vec3 cor_prof_in = prof_comecando.xyz;
  float comecando = prof_comecando.w;

  float grao = motion.y;
  float intensidade = motion.z;
  float drag_v = motion.w;

  float w0 = max(0.0, 1.0 - abs(scene_p - 0.0));
  float w1 = max(0.0, 1.0 - abs(scene_p - 1.0));
  float w2 = max(0.0, 1.0 - abs(scene_p - 2.0));
  float w3 = max(0.0, 1.0 - abs(scene_p - 3.0));

  float calma = mix(1.0, 0.24, w2) * mix(1.0, 0.65, comecando);
  float ciclo = time * 0.349;
  float deriva = sin(ciclo + seed_vec.x * 0.3) * 0.028 * calma;
  float deriva_b = cos(ciclo * 0.85 + seed_vec.y * 0.25) * 0.022 * calma;

  float ang = -0.38 * w0 + 0.24 * w1 - 0.18 * w2 + 0.34 * w3 + drag_v * 0.16;
  vec2 seam_dir = vec2(sin(ang), cos(ang));
  vec2 seam_tan = vec2(cos(ang), -sin(ang));

  vec2 e0 = avaliar_empurrao(uv, aspect, seam_dir, ripple0);
  vec2 e1 = avaliar_empurrao(uv, aspect, seam_dir, ripple1);
  vec2 e2 = avaliar_empurrao(uv, aspect, seam_dir, ripple2);
  vec2 e3 = avaliar_empurrao(uv, aspect, seam_dir, ripple3);
  float nudge_total = clamp(e0.x + e1.x + e2.x + e3.x, -0.14, 0.14);
  float touch_sheen = clamp(e0.y + e1.y + e2.y + e3.y, 0.0, 0.8);

  float ptr_proj = dot(ponteiro, seam_dir) * 0.075;

  float u_along = dot(p, seam_tan);
  float arco = sin(u_along * 2.15 + ciclo * 0.5 + seed_vec.x * 0.4) * 0.045
             + cos(u_along * 1.1 - ciclo * 0.35) * 0.024;

  float offset_base = 0.23 * w0 + 0.17 * w1 + 0.29 * w2 + 0.19 * w3;
  float d_seam = dot(p, seam_dir) - (offset_base + deriva + arco + ptr_proj + nudge_total + drag_v * 0.08);

  float largura_faixa = 0.085 + 0.025 * w1;
  float mask_lima = smoothstep(-largura_faixa, largura_faixa, d_seam);

  float ang_y = ang + 0.78;
  vec2 y_dir = vec2(sin(ang_y), cos(ang_y));
  float y_offset = 0.42 * w0 + 0.26 * w1 + 0.48 * w2 + 0.29 * w3;
  float d_yellow = dot(p, y_dir) - (y_offset + deriva_b - nudge_total * 0.55);
  float forca_amarelo = (0.28 * w0 + 0.92 * w1 + 0.18 * w2 + 0.72 * w3) * mix(1.0, 0.55, comecando);
  float mask_amarelo = smoothstep(-0.068, 0.068, d_yellow) * smoothstep(-0.18, 0.14, d_seam) * forca_amarelo;

  vec3 petroleo_escuro = cor_prof_in * 0.36 + vec3(0.0022, 0.0075, 0.0086);
  vec3 petroleo_medio = cor_prof_in * 0.72 + vec3(0.0035, 0.0115, 0.0125);
  float grad_petroleo = clamp(0.5 - p.y * 0.45 + p.x * 0.2, 0.0, 1.0);
  vec3 plano_petroleo = mix(petroleo_escuro, petroleo_medio, grad_petroleo);

  vec3 lima_rico = cor_lima_in * (0.48 + 0.20 * intensidade);
  vec3 lima_vivo = cor_lima_in * (0.76 + 0.18 * intensidade);
  vec3 plano_lima = mix(lima_rico, lima_vivo, clamp(smoothstep(0.0, 0.42, d_seam), 0.0, 1.0));

  vec3 plano_amarelo = cor_amarelo_in * (0.86 * intensidade);

  vec3 col = mix(plano_petroleo, plano_lima, mask_lima);
  col = mix(col, plano_amarelo, clamp(mask_amarelo, 0.0, 0.92));

  float seam_dist = d_seam / 0.09;
  float seam_edge = exp(-(seam_dist * seam_dist));
  col = col + mix(cor_lima_in, cor_amarelo_in, 0.5) * (seam_edge * touch_sheen * 0.20);

  float vig = 1.0 - smoothstep(0.45, 1.25, length(p * vec2(0.88, 0.92)));
  col = col * (0.68 + 0.32 * vig);

  vec3 col_srgb = pow(clamp(col, vec3(0.00001), vec3(1.0)), vec3(0.45454545));
  vec2 pixel_coord = floor(uv * res);
  float g_fine = hash21(pixel_coord + vec2(seed_vec.x * 17.0, seed_vec.y * 23.0)) - 0.5;
  float grain_strength = (0.028 + 0.018 * seam_edge) * grao;
  vec3 col_final = clamp(col_srgb + vec3(g_fine * grain_strength), vec3(0.0), vec3(1.0));

  fragColor = vec4(col_final, 1.0);
}
`;
