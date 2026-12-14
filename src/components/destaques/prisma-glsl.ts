// Chunks GLSL compartilhados pelo prisma do banner da home e pelo botão Salvar
// PNG da retrospectiva. As geometrias ficam em cada consumidor (strip de contorno
// no banner, triângulo fullscreen com SDF de cápsula no botão); aqui vivem só as
// funções e constantes idênticas nos dois, para que correções valham dos dois lados.

// Velocidade do giro do prisma, em rad/s: volta completa em ~30s. A emenda u=0
// do mapa de espectro concentra energia; o giro faz a concentração visitar o
// perímetro inteiro em vez de ficar ancorada num lado só.
export const PRISMA_GIRO_RAD_S = 0.21;

// Ruído de deriva dos relógios do prisma (vertex shader dos dois consumidores).
export const GLSL_PRISMA_RUIDO = `
float aleatorio(float x) {
  x = fract(x * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}
float deriva(float t, float chave) {
  float i = floor(t), f = fract(t);
  return 2. * mix(aleatorio(i + chave), aleatorio(i + 1. + chave), f * f * (3. - 2. * f)) - 1.;
}
vec3 correntes(vec3 relogios, vec3 chaves) {
  return vec3(deriva(relogios.r, chaves.r), deriva(relogios.g, chaves.g), deriva(relogios.b, chaves.b));
}
`;

// Relógios, desvios, fase óptica e giro do prisma: cada cor ganha velocidade,
// direção e fase próprias a partir do tempo e da semente.
export const GLSL_PRISMA_RELOGIOS = `
void prismaRelogios(float t, float semente, out vec3 relogios, out vec3 desvios, out vec3 faseOptica, out float giro) {
  float soltar = smoothstep(.1, 1.6, t);
  vec3 chaves = semente + vec3(11.7, 64.3, 132.9);
  relogios = t / 4.15 + .022 * sin(.91 * t) + soltar * .077 * correntes(t * vec3(.83, 1.04, .71), chaves);
  desvios = soltar * .17 * correntes(t * vec3(1.18, .69, .97), chaves + 37.2);
  faseOptica = .74 * t + vec3(-.29, 0., .24) + soltar * .79 * correntes(t * vec3(.52, .83, .61), chaves + 91.);
  giro = t * ${PRISMA_GIRO_RAD_S};
}
`;

// Óptica do prisma: dispersão de Cauchy, leitura do mapa de luz e tonemap.
// A amostragem é única de propósito: os vãos escuros do mapa separam as partículas.
export const GLSL_PRISMA_OPTICA = `
float refratar(float onda, vec3 incidente, vec3 normal, vec2 tangente) {
  // Dispersão de Cauchy: o índice aumenta para os comprimentos de onda mais curtos.
  float indice = 1.50 + .013 / (onda * onda);
  vec3 raio = refract(incidente, normal, 1. / indice);
  return 1.45 * dot(raio.xy, tangente) / max(.25, -raio.z) + 3.8 * (indice - 1.545);
}
vec3 luzIncidente(sampler2D iluminacao, vec3 u, vec3 t, float nivel) {
  // O mapa contém só a luz ao longo do contorno da referência × tempo, sem geometria.
  vec3 amostra = vec3(textureLod(iluminacao, vec2(u.r, t.r), nivel).r,
                      textureLod(iluminacao, vec2(u.g, t.g), nivel).g,
                      textureLod(iluminacao, vec2(u.b, t.b), nivel).b);
  vec3 linear = mix(amostra / 12.92, pow((amostra + .055) / 1.055, vec3(2.4)), step(.04045, amostra));
  return -log(max(vec3(.012), 1. - linear));
}
vec3 paraTela(vec3 linear) {
  // Ponto de branco da exposição. Cada canal satura pela sua própria energia.
  linear = min(vec3(1.), linear + .18 * pow(linear, vec3(5.)));
  return mix(12.92 * linear, 1.055 * pow(linear, vec3(1. / 2.4)) - .055, step(.0031308, linear));
}

// Comprimento de arco ao longo do contorno: uma frente de luz atravessa cada
// lado sem travar nas quinas. Devolve o ângulo parametrizado em [-PI, PI].
float arcoPrisma(vec2 ponto, vec2 q, vec2 canto, vec2 reto, float raio, float quarto) {
  const float PI = 3.14159265;
  float arco;
  if (min(q.x, q.y) > 0.) arco = reto.y + raio * atan(canto.y, canto.x);
  else if (q.x > q.y) arco = min(abs(ponto.y), reto.y);
  else arco = quarto - min(abs(ponto.x), reto.x);
  float a = .5 * PI * arco / quarto;
  return (ponto.x < 0. ? PI - a : a) * (ponto.y < 0. ? -1. : 1.);
}
`;
