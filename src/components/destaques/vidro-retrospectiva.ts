// Arte da capa. O WebP usado antes da primeira pintura é o quadro (formacao=1, perto=0).
const VERTICE = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 0., 1.);
}`;

const FRAGMENTO = `#version 300 es
precision highp float;
uniform float lado;
uniform float formacao;
uniform float perto;
out vec4 cor;

float grao(vec2 p) {
  vec3 h = fract(p.xyx * .1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z) - .5;
}

mat2 giro(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  vec2 p = (gl_FragCoord.xy / lado - .5) * 2.;
  vec3 papel = vec3(.0588, .110, .105);
  vec3 petroleo = vec3(.075, .249, .234);
  vec3 jade = vec3(.198, .512, .415);
  vec3 lima = vec3(.625, .785, .257);
  vec3 ouro = vec3(1., .842, .237);
  vec3 perola = vec3(.96, .972, .765);

  vec2 miolo = vec2(.055, .065);
  float luz = exp(-dot(p-miolo, p-miolo) * 10.);
  vec3 tinta = papel + vec3(.014,.061,.038) * exp(-dot(p,p)*1.7);
  tinta += vec3(.12,.105,.018) * luz;

  // Lâminas transversais de uma mesma dobra. A abertura muda seu ângulo, espessura e paralaxe.
  for (int i=0; i<5; ++i) {
    float k = float(i)/4.;
    // O primeiro quadro coincide com a impressão. A luz abre as lâminas de dentro para fora.
    float fase = smoothstep(.16*(1.-k), .78+.22*(1.-k), formacao);
    float pulso = sin(3.14159265*fase);
    float vao = 1. + .36*pulso + .15*perto;
    vec2 eixo = mix(vec2(-.105,-.125), miolo, k) * vao;
    vec2 q = giro(.48 + .63*k + (vao-1.)*(.38 + .85*k)) * (p-eixo);
    float raio = .96 - .48*k;
    q /= vec2(raio, raio * (.57 + .12*k + .49*(vao-1.)));
    q.y += (.29+.17*k) * (q.x*q.x-.25) - .12*q.x;
    float a = atan(q.y,q.x);
    float dobra = 1. + .12*cos(3.*a+.9*k) + .045*sin(2.*a-.5);
    float d = length(q) / dobra;
    float esp = .27 + .125*(.5+.5*cos(a-.7)) + .04*k;
    float faixa = (1.-d)/esp;
    float anti = 2.2/(lado*raio*esp);
    float vidro = smoothstep(-anti,anti,faixa) * (1.-smoothstep(1.-anti,1.+anti,faixa));
    float topo = clamp(faixa,0.,1.);
    float anguloLuz = a + .4*k - .25*perto - .52*pulso;
    float frente = .5 + .5*cos(anguloLuz-1.98);
    float lamina = sin(3.14159 * topo);
    float brilho = clamp(.21 + .67*frente + .24*lamina - .14*k, 0., 1.);
    vec3 camada = mix(petroleo, jade, smoothstep(.1,.56,brilho));
    camada = mix(camada, lima, smoothstep(.43,.91,brilho));
    camada = mix(camada, ouro, (.32+.18*k) * smoothstep(.70,.99,brilho));
    float cetim = exp(-pow((topo-(.19+.26*frente))*4.7,2.)) * frente;
    camada = mix(camada, perola, .68*cetim);
    float reflexoFrio = exp(-pow((topo-.6)*6.,2.)) * (.5+.5*cos(a+.65));
    camada = mix(camada, vec3(.59,.80,.74), .35*reflexoFrio);
    camada *= .78 + .22*lamina;
    float fio = exp(-abs(faixa-.025) * 18.);
    camada = mix(camada, perola, fio*(.22+.70*frente));
    camada *= 1.-.37*smoothstep(.78,1.,topo);
    float sombra = exp(-abs(faixa-1.06)*5.0);
    tinta *= 1.-.35*sombra;
    tinta += .039*frente*exp(-abs(faixa)*3.)*vec3(.85,.98,.49);
    tinta = mix(tinta, camada, vidro*.97);
  }

  // O ponto da marca fica guardado dentro da abertura.
  float ponto = length(p-miolo);
  float claridade = sin(3.14159265*formacao);
  tinta += vec3(.33,.235,.04)*exp(-ponto*(10.5-1.5*perto-2.*claridade));
  tinta = mix(tinta, mix(ouro, perola, .54), 1.-smoothstep(.025,.029+1./lado,ponto));
  float fibra = grao(floor(gl_FragCoord.xy));
  tinta += fibra * (.034 + .038 * smoothstep(.15,.66,tinta.g));
  cor = vec4(tinta,1.);
}`;

export function prepararVidro(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power",
  });
  if (!gl) return null;
  const programa = gl.createProgram();
  if (!programa) return null;
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]] as const) {
    const shader = gl.createShader(tipo);
    if (!shader) {
      gl.deleteProgram(programa);
      return null;
    }
    gl.shaderSource(shader, fonte);
    gl.compileShader(shader);
    gl.attachShader(programa, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    gl.deleteProgram(programa);
    return null;
  }
  gl.useProgram(programa);
  const lado = gl.getUniformLocation(programa, "lado");
  const forma = gl.getUniformLocation(programa, "formacao");
  const perto = gl.getUniformLocation(programa, "perto");
  return {
    pintar(tamanho: number, formacao: number, proximidade: number) {
      if (canvas.width !== tamanho || canvas.height !== tamanho) {
        canvas.width = canvas.height = tamanho;
        gl.viewport(0, 0, tamanho, tamanho);
      }
      gl.uniform1f(lado, tamanho);
      gl.uniform1f(forma, formacao);
      gl.uniform1f(perto, proximidade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    encerrar() {
      gl.deleteProgram(programa);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
