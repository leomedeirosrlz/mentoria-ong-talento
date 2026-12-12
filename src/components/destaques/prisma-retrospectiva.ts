import { criarPrograma } from "./programa-webgl";

const VERTICE = `#version 300 es
precision highp float;
uniform vec4 caixa; // largura, altura, margem do halo e raio do cartão, em CSS px
uniform float tempo;
uniform float semente;
out vec2 ponto;
flat out vec3 relogios;
flat out vec3 desvios;
flat out vec3 faseOptica;
flat out float giro;

float aleatorio(float x) {
  x = fract(x * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}
float deriva(float t, float chave) {
  float i = floor(t), f = fract(t);
  return 2. * mix(aleatorio(i + chave), aleatorio(i + 1. + chave), f*f*(3.-2.*f)) - 1.;
}
vec3 correntes(vec3 relogios, vec3 chaves) {
  return vec3(deriva(relogios.r, chaves.r), deriva(relogios.g, chaves.g), deriva(relogios.b, chaves.b));
}

void main() {
  // Um strip contorna a janela. Nenhum fragmento é gerado no miolo do cartão.
  const vec2 cantos[5] = vec2[5](vec2(0,0), vec2(1,0), vec2(1,1), vec2(0,1), vec2(0,0));
  vec2 metade = caixa.xy * .5;
  float recuo = (gl_VertexID % 2 == 0) ? 0. : caixa.z + caixa.w + 3.;
  ponto = (2. * cantos[gl_VertexID / 2] - 1.) * max(metade - recuo, vec2(0.));
  gl_Position = vec4(ponto / metade * vec2(1.,-1.), 0., 1.);

  // As fontes iluminam o mesmo vidro. Cada cor ganha sua velocidade, direção e fase.
  float t = tempo;
  float soltar = smoothstep(.1, 1.6, t);
  vec3 chaves = semente + vec3(11.7, 64.3, 132.9);
  relogios = t/4.15 + .022*sin(.91*t) + soltar*.077*correntes(t*vec3(.83,1.04,.71), chaves);
  desvios = soltar*.17*correntes(t*vec3(1.18,.69,.97), chaves+37.2);
  faseOptica = .74*t + vec3(-.29,0.,.24) + soltar*.79*correntes(t*vec3(.52,.83,.61),chaves+91.);
  // A emenda u=0 do mapa concentra a energia; sem giro ela fica parada no lado
  // direito do cartão. A volta de ~30s faz a concentração visitar o perímetro.
  giro = t * .21;
}`;

const FRAGMENTO = `#version 300 es
precision highp float;
uniform vec4 caixa;
uniform sampler2D iluminacao;
in vec2 ponto;
flat in vec3 relogios;
flat in vec3 desvios;
flat in vec3 faseOptica;
flat in float giro;
out vec4 cor;

float refratar(float onda, vec3 incidente, vec3 normal, vec2 tangente) {
  // Dispersão de Cauchy: o índice aumenta para os comprimentos de onda mais curtos.
  float indice = 1.50 + .013 / (onda * onda);
  vec3 raio = refract(incidente, normal, 1. / indice);
  return 1.45 * dot(raio.xy, tangente) / max(.25, -raio.z) + 3.8 * (indice - 1.545);
}
vec3 luzIncidente(vec3 u, vec3 t, float nivel) {
  // O mapa contém só a luz ao longo do contorno da referência × tempo, sem geometria.
  vec3 amostra = vec3(textureLod(iluminacao,vec2(u.r,t.r),nivel).r,
                      textureLod(iluminacao,vec2(u.g,t.g),nivel).g,
                      textureLod(iluminacao,vec2(u.b,t.b),nivel).b);
  vec3 linear = mix(amostra/12.92, pow((amostra+.055)/1.055,vec3(2.4)),step(.04045,amostra));
  return -log(max(vec3(.012), 1.-linear));
}
vec3 paraTela(vec3 linear) {
  // Ponto de branco da exposição. Cada canal satura pela sua própria energia.
  linear = min(vec3(1.), linear + .18*pow(linear,vec3(5.)));
  return mix(12.92*linear, 1.055*pow(linear,vec3(1./2.4))-.055, step(.0031308,linear));
}

void main() {
  vec2 metade = caixa.xy*.5 - caixa.z - 1.;
  float raio = min(caixa.w - 1., min(metade.x,metade.y));
  vec2 q = abs(ponto) - metade + raio;
  vec2 canto = max(q,0.);
  float d = length(canto) + min(max(q.x,q.y),0.) - raio;
  float pixel = max(.40, fwidth(d));
  if (d < -3. || d > caixa.z + 1.) { cor = vec4(0.); return; }

  vec2 fora = length(canto) > .001 ? normalize(canto) : (q.x > q.y ? vec2(1,0) : vec2(0,1));
  fora *= sign(ponto);
  vec2 tangente = vec2(-fora.y,fora.x);
  // Comprimento de arco: uma frente de luz atravessa cada lado sem travar nas quinas.
  const float PI = 3.14159265;
  vec2 reto = metade - raio;
  float quarto = reto.x + reto.y + .5*PI*raio;
  float arco;
  if (min(q.x,q.y) > 0.) arco = reto.y + raio*atan(canto.y,canto.x);
  else if (q.x > q.y) arco = min(abs(ponto.y),reto.y);
  else arco = quarto - min(abs(ponto.x),reto.x);
  float a = .5*PI*arco/quarto;
  a = (ponto.x < 0. ? PI-a : a) * (ponto.y < 0. ? -1. : 1.);
  float faceta = .15*sin(3.*a+faseOptica.g) + .065*sin(5.*a-faseOptica.b);
  float bisel = .64 + .26*clamp(d,-1.,1.);
  vec3 normal = normalize(vec3((fora + tangente*faceta)*bisel, .78));
  vec3 incidente = normalize(vec3(.31,-.24,-1.));
  vec3 angulo = a + giro + desvios + .32*vec3(refratar(.650,incidente,normal,tangente),
                                        refratar(.535,incidente,normal,tangente),
                                        refratar(.455,incidente,normal,tangente));
  // A espessura irregular do vidro dobra os feixes e os concentra nas cáusticas.
  vec3 onda = 4.*a + faseOptica;
  vec3 dobra = 7.*a - .63*faseOptica;
  angulo += .080*sin(onda) + .035*sin(dobra);
  vec3 foco = inversesqrt(max(vec3(.26), abs(1. + .32*cos(onda) + .245*cos(dobra))));
  vec3 u = angulo / (2.*PI);
  float fresnel = .044 + .956*pow(1.-clamp(dot(-incidente,normal),0.,1.),5.);
  vec3 direto = luzIncidente(u, relogios, 0.);
  vec3 refletido = luzIncidente(u+.021+.014*faceta, relogios+.012, .65);
  vec3 espectro = (.94+.19*foco)*direto + (.15+.37*fresnel)*refletido;
  // Energia aditiva em espaço linear. A sobreposição dos três feixes produz a luz branca.
  vec3 energia = vec3(dot(espectro,vec3(.976,.020,.004)),
                      dot(espectro,vec3(.018,.963,.019)),
                      dot(espectro,vec3(.004,.025,.971)));
  vec3 linear = 1. - exp(-energia);
  vec3 tinta = paraTela(linear);

  float espessura = .71 + .26*(.5+.5*fora.y);
  float fio = 1.-smoothstep(espessura-.5*pixel,espessura+.5*pixel,abs(d));
  float foraDoFio = max(d,0.);
  float pico = max(linear.r,max(linear.g,linear.b));
  float halo = (.42*exp(-foraDoFio/2.7) + .26*exp(-.5*foraDoFio*foraDoFio/32.))
             * (.20+.80*pico) * smoothstep(-1.8,-.45,d) * (1.-smoothstep(7.,caixa.z+.8,foraDoFio));
  float cobertura = fio + (1.-fio)*halo;
  float difusao = clamp(log2(1.+(2.+2.*foraDoFio)*256./(4.*quarto)),0.,4.);
  vec3 luzDifusa = paraTela(1.-exp(-1.28*luzIncidente(u,relogios,difusao)));
  cor = vec4(tinta*fio + luzDifusa*(1.-fio)*halo, cobertura);
}`;

export function prepararPrisma(canvas: HTMLCanvasElement, mapa: HTMLImageElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const programa = criarPrograma(gl, VERTICE, FRAGMENTO);
  if (!programa) return null;
  const textura = gl.createTexture();
  if (!textura) {
    gl.deleteProgram(programa);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mapa);
    gl.generateMipmap(gl.TEXTURE_2D);
  } catch {
    gl.deleteTexture(textura);
    gl.deleteProgram(programa);
    return null;
  }
  const caixa = gl.getUniformLocation(programa, "caixa");
  const tempo = gl.getUniformLocation(programa, "tempo");
  const semente = gl.getUniformLocation(programa, "semente");
  gl.uniform1f(semente, Math.random() * 2048);
  gl.clearColor(0, 0, 0, 0);
  return {
    dimensionar(largura: number, altura: number, margem: number, raio: number) {
      const densidade = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(largura * densidade));
      const h = Math.max(1, Math.round(altura * densidade));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform4f(caixa, largura, altura, margem, raio);
    },
    pintar(segundos: number) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(tempo, segundos);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 10);
    },
    encerrar() {
      gl.deleteTexture(textura);
      gl.deleteProgram(programa);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
