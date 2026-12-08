// Vidro fosco e luz refratada. Mesmo campo óptico nas duas APIs.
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

float gauss(float x) { return exp(-x * x); }

float toque(vec2 uv, vec4 r) {
  vec2 d = (uv - r.xy) * vec2(1.6, 1.0);
  return r.w * exp(-max(r.z, 0.0) * 4.8 - 9.0 * dot(d, d));
}

void main() {
  vec2 uv = v_uv;
  // Duas faces curvas projetam luz nas margens. A separação entre a luz
  // difusa e o filete refratado dá espessura ao vidro e deixa o texto em repouso.
  float aspecto = clamp(params0.x / max(params0.y, 1.0), 0.70, 1.60);
  float tempo = lima_time.w * 0.30 + params1.z * 2.0;
  float capitulo = amarelo_cena.w;
  float impulso = toque(uv, ripple0) + toque(uv, ripple1) + toque(uv, ripple2) + toque(uv, ripple3);
  vec2 mao = (params0.zw - vec2(0.5)) * vec2(0.105, 0.075);
  vec2 plano = (uv - vec2(0.5) - mao) * vec2(aspecto, 1.0);
  float janela = max(0.0, 1.0 - abs(capitulo - 1.0));
  float prisma = max(0.0, 1.0 - abs(capitulo - 2.0));
  float eco = max(0.0, 1.0 - abs(capitulo - 3.0));
  float giro = prisma * 1.03 - janela * 0.22 + eco * 0.34;
  vec2 p = vec2(plano.x * cos(giro) - plano.y * sin(giro), plano.x * sin(giro) + plano.y * cos(giro));
  float x = p.x + (params1.x - 0.5) * 0.48;
  float y = p.y - motion.w * 0.06;
  float angulo = clamp(motion.x, -0.82, 0.82);
  float folego = sin(tempo) * 0.024;
  float foco = sin(x * (2.4 + capitulo * 0.55) - tempo * 0.60) * 0.028;
  float topo = -0.54 + (0.25 + folego) * gauss((x + 0.16) * (2.1 + capitulo * 0.32))
             + x * angulo + foco + janela * 0.085 * sin(x * 4.1);
  float base = 0.53 - (0.24 - folego) * gauss((x - 0.20) * (2.8 - capitulo * 0.24))
             - x * angulo * 0.60 + foco * 0.6;
  float a = y - topo + impulso * 0.035;
  float b = y - base - impulso * 0.04;
  float focoA = gauss((x + 0.23 + folego) * 1.9);
  float focoB = gauss((x - 0.19 - folego) * 2.3);
  float difusa = gauss(a / 0.115) * focoA * 0.72 + gauss(b / 0.105) * focoB * 0.87;
  float dobra = gauss((a - 0.048) / 0.025) * focoA * 0.54 + gauss((b + 0.052) / 0.034) * focoB * 0.77
              + eco * gauss((b + 0.135) / 0.024) * focoB * 0.48;
  float reflexo = gauss((a + 0.012) / 0.018) * focoA * 0.77 + gauss((b - 0.004) / 0.023) * focoB;
  float leitura = 0.36 + 0.64 * smoothstep(0.08, 0.32, length(p * vec2(0.85, 1.0)));
  float energia = leitura * clamp(motion.z + impulso * 0.20, 0.48, 1.22);
  vec3 vidro = prof_comecando.rgb * (0.88 + 0.2 * gauss(x * 1.8));
  vec3 cor = mix(vidro, lima_time.rgb, clamp((difusa + dobra) * energia, 0.0, 1.0));
  vec3 luz = mix(amarelo_cena.rgb, vec3(1.0, 0.99, 0.96), 0.15);
  vec3 refratada = mix(cor, luz, clamp(reflexo * energia, 0.0, 1.0));
  vec3 srgb = max(1.055 * pow(max(refratada, vec3(0.0001)), vec3(1.0 / 2.4)) - vec3(0.055), vec3(0.0));
  float grao = hash21(floor(uv * params0.xy) + params1.zw * 19.0) - 0.5;
  vec3 final_srgb = clamp(srgb + vec3(grao * (0.055 + difusa * 0.035) * motion.y), vec3(0.0), vec3(1.0));

  fragColor = vec4(final_srgb, 1.0);
}
`;
