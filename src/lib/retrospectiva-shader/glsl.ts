import { GRADE_ATLAS, LADO_CHAPA, MARGEM_ATLAS, ORDEM_MATRIZES, vetoresDaMatriz } from "./matrizes";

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
  vec4 amarelo_cena;   // cor_amarelo.rgb, sceneProgress (origem da composição)
  vec4 prof_comecando; // cor_profundidade.rgb, comecando
  vec4 motion;         // rotacao, grao, intensidade, deslocamentoVertical
  vec4 ripple0;        // x, y, idadeSeg, forca
  vec4 ripple1;        // x, y, idadeSeg, forca
  vec4 ripple2;        // x, y, idadeSeg, forca
  vec4 ripple3;        // x, y, idadeSeg, forca
  vec4 passagem;       // destino, fração, sentido
  vec4 banhoAntes;
  vec4 luzAntes;
  vec4 papelAntes;
  vec4 entradaBanho;
  vec4 entradaLuz;
};

uniform sampler2D chapas;
in vec2 v_uv;
out vec4 fragColor;

float hash21(vec2 p_in) {
  vec2 p = fract(p_in * vec2(123.34, 456.21));
  p = p + dot(p, p + vec2(45.32, 45.32));
  return fract(p.x * p.y);
}

const int N = ${ORDEM_MATRIZES.length};
const vec2 pivos[N] = vec2[N](${vetoresDaMatriz("pivo", "vec2")});
const vec4 movimentos[N] = vec4[N](${vetoresDaMatriz("movimento", "vec4")});

vec2 localDaChapa(vec2 uv, int id, float camada, float t, vec2 mao) {
  vec2 pivot = pivos[id];
  vec4 m = movimentos[id];
  float razao = clamp(params0.x / max(1.0, params0.y), 0.39, 2.5);
  float circular = (id == 0 || id == 5 || id == 7) ? 0.36 : 0.06;
  float aspecto = pow(razao, circular);
  vec2 p = (uv - pivot) * vec2(aspecto, 1.0 / aspecto);
  float largura = smoothstep(1.0, 1.77, razao);
  // Abrir o enquadramento no monitor conserva as duas margens da gravura.
  p = mix(p, (uv - vec2(.5)) * vec2(1.12, 1.1) + vec2(.5) - pivot, largura);
  float fase = t + camada * 0.48;
  float ang = m.z * sin(fase) + motion.x * 0.04;
  p = vec2(p.x * cos(ang) - p.y * sin(ang), p.x * sin(ang) + p.y * cos(ang));
  p.y *= 1.0 + m.w * sin(fase);
  p += m.xy * vec2(sin(fase), cos(fase)) + mao * (0.66 + camada * 0.43);
  if (id == 3) p.y += 0.048 * sin(p.x * 10.0 + t * 1.6);
  if (id == 1 || id == 6) p.x += p.y * sin(fase) * 0.07;
  p += pivot + (params1.xy - 0.5) * 0.030;
  vec2 grid = vec2(${GRADE_ATLAS[0]}.0, ${GRADE_ATLAS[1]}.0);
  vec2 cell = vec2(float(id % ${GRADE_ATLAS[0]}), float(id / ${GRADE_ATLAS[0]}));
  vec2 tile = (p + ${MARGEM_ATLAS}) / ${1 + 2 * MARGEM_ATLAS};
  return (cell + clamp(tile, vec2(${0.5 / LADO_CHAPA}), vec2(${1 - 0.5 / LADO_CHAPA}))) / grid;
}

vec2 inverterEntrada(vec2 uv, vec4 pose) {
  vec2 p = uv - vec2(0.5) - pose.xy;
  return vec2(dot(p, pose.zw), dot(p, vec2(-pose.w, pose.z))) + vec2(0.5);
}

vec2 relevo(vec2 uv, float indice, float t, vec2 mao, bool entrando) {
  int id = clamp(int(indice + 0.5), 0, N - 1);
  bool formar = entrando && passagem.w < 1.0;
  float banho = texture(chapas, localDaChapa(formar ? inverterEntrada(uv, entradaBanho) : uv, id, 0.0, t, mao)).r;
  float luz = texture(chapas, localDaChapa(formar ? inverterEntrada(uv, entradaLuz) : uv, id, 1.0, t, mao)).g;
  return vec2(banho, luz);
}

float toque(vec2 uv, vec4 r) {
  if (r.w == 0.0 || r.z > 2.0) return 0.0;
  vec2 d = (uv - r.xy) * vec2(1.4, 1.0);
  return r.w * exp(-max(r.z, 0.0) * 4.0 - 9.0 * dot(d, d));
}

void main() {
  vec2 uv = v_uv;
  float t = lima_time.w * 0.34 + params1.z * 0.24;
  float impulso = toque(uv, ripple0) + toque(uv, ripple1) + toque(uv, ripple2) + toque(uv, ripple3);
  vec2 mao = (params0.zw - vec2(0.5)) * vec2(0.065, 0.048);
  mao.y += motion.w * 0.045 + impulso * 0.026;
  vec2 campos = relevo(uv, passagem.x, t, mao, true);
  float mistura = 1.0;
  if (passagem.y < 1.0) {
    float eixo = 0.88 * uv.y + 0.12 * uv.x + 0.025 * sin(uv.x * 3.14159);
    float posicao = passagem.z > 0.0 ? 1.0 - eixo : eixo;
    float frente = mix(-0.22, 1.22, smoothstep(0.0, 1.0, passagem.y));
    mistura = 1.0 - smoothstep(frente - 0.16, frente + 0.16, posicao);
    campos = mix(relevo(uv, amarelo_cena.w, t, mao, false), campos, mistura);
  }
  float largura = smoothstep(1.0, 1.77, params0.x / max(params0.y, 1.0));
  float leitura = mix(mix(0.28, 0.085, largura), 1.0, smoothstep(0.14, 0.48, length((uv - vec2(0.5)) * vec2(1.15, 1.0))));
  float veio = smoothstep(0.08, 0.45, campos.x) * (1.0 - smoothstep(0.46, 0.92, campos.x));
  float lampada = 0.5 + 0.5 * sin(uv.x * 5.7 - uv.y * 3.9 + t * 0.68);
  float banho = clamp(campos.x * (0.45 + 0.52 * lampada) * leitura * motion.z, 0.0, 1.0);
  float luz = clamp((campos.y * (0.73 + 0.26 * lampada) + veio * 0.31) * leitura * motion.z, 0.0, 1.0);
  vec3 papel = mix(papelAntes.rgb, prof_comecando.rgb, mistura);
  vec3 difusa = mix(banhoAntes.rgb, lima_time.rgb, mistura);
  vec3 reflexo = mix(luzAntes.rgb, amarelo_cena.rgb, mistura);
  vec3 linear = mix(mix(papel, difusa, banho), reflexo, luz);
  vec3 srgb = max(1.055 * pow(max(linear, vec3(0.0001)), vec3(1.0 / 2.4)) - vec3(0.055), vec3(0.0));
  float grao = hash21(floor(uv * params0.xy) + params1.zw * 19.0) - 0.5;
  fragColor = vec4(clamp(srgb + grao * (0.045 + veio * 0.04) * motion.y, 0.0, 1.0), 1.0);
}
`;
