import { MATRIZES, type MatrizVidro } from "@/lib/retrospectiva-shader/matrizes";
import { MARCA } from "./arte-edicao";
import { desenharCirculoCanetaCanvas } from "./circulo-caneta";
import { tracoDoPerfil } from "./emblemas";
import { medidaDeTempo, type EncontroStory, type DadosStories } from "@/lib/retrospectiva-stories";

const { lima, amarelo, tinta, papel } = MARCA;
export const PALETAS_CARTAZ = {
  lima: { nome: "Lima", papel: lima, banho: "#c8dd70", luz: amarelo, tinta, acento: "#28331c" },
  sol: { nome: "Amarelo", papel: amarelo, banho: "#d8ae25", luz: "#fff1a8", tinta, acento: "#344420" },
  folha: { nome: "Papel", papel, banho: "#d4dfad", luz: lima, tinta, acento: "#486225" },
  petroleo: { nome: "Petróleo", papel: "#183639", banho: "#37756f", luz: lima, tinta: papel, acento: "#d5e8a6" },
  mata: { nome: "Mata", papel: "#283121", banho: "#778e3f", luz: amarelo, tinta: papel, acento: amarelo },
} as const;
const PALETAS = PALETAS_CARTAZ;
export type PaletaCartaz = keyof typeof PALETAS;
type Paleta = PaletaCartaz;
export const ORDEM_PALETAS_CARTAZ: PaletaCartaz[] = ["lima", "sol", "folha", "petroleo", "mata"];
const ORDEM = ORDEM_PALETAS_CARTAZ;
const MODELOS = {
  resumo: { nome: "Minha jornada em dupla", paleta: "lima", matriz: "capa" },
  tempo: { nome: "Nosso tempo", paleta: "sol", matriz: "arte_final" },
  lembranca: { nome: "Uma lembrança", paleta: "folha", matriz: "fotograma" },
  assuntos: { nome: "Deu assunto", paleta: "petroleo", matriz: "afinidade" },
  perfil: { nome: "Nosso perfil", paleta: "mata", matriz: "perfil" },
  combinados: { nome: "Do papel", paleta: "mata", matriz: "dobras" },
  data: { nome: "A primeira data", paleta: "sol", matriz: "panorama" },
} as const satisfies Record<string, { nome: string; paleta: Paleta; matriz: MatrizVidro }>;
export type ModeloCartaz = keyof typeof MODELOS;
export type PreferenciasCartaz = {
  modelo: ModeloCartaz;
  formato: "9:16" | "1:1";
  nome: boolean;
  lembranca: boolean;
  cores?: Partial<Record<ModeloCartaz, Paleta>>;
};
export const CARTAZ_INICIAL: PreferenciasCartaz = {
  modelo: "resumo", formato: "9:16", nome: true, lembranca: true,
};

export function tintaDoCartaz(modelo: ModeloCartaz, cores?: PreferenciasCartaz["cores"]) {
  return PALETAS[cores?.[modelo] ?? MODELOS[modelo].paleta];
}

export function trocarTinta(modelo: ModeloCartaz, cores: PreferenciasCartaz["cores"]) {
  const atual = cores?.[modelo] ?? MODELOS[modelo].paleta;
  return { ...cores, [modelo]: ORDEM[(ORDEM.indexOf(atual) + 1) % ORDEM.length] };
}

export function modelosDaEdicao(dados: DadosStories) {
  const ids: ModeloCartaz[] = dados.comecando
    ? [...(dados.encontros[0]?.dataCurta ? ["data" as const] : []), "lembranca"]
    : ["resumo"];
  if (!dados.comecando) {
    if (dados.minutosEmDupla) ids.push("tempo");
    if (dados.encontros.length) ids.push("lembranca");
    if (dados.conversas.assuntos.length) ids.push("assuntos");
    if (dados.conversas.persona) ids.push("perfil");
  }
  if (dados.combinados.some(c => c.status === "feito")) ids.push("combinados");
  return ids.map((id) => ({ id, nome: MODELOS[id].nome }));
}

const COR_PONTO_MARCA = MARCA.amarelo;
const COR_VC_MARCA = MARCA.lima;
// Mitr só vem em 400 a 700 e sem face itálica: o navegador sintetizaria a
// inclinação de um jeito no canvas e de outro no PNG. A inclinação explícita
// (a do logo oficial, perto de 12 graus) sai igual em qualquer exportação.
const INCLINACAO_MARCA = Math.tan((12 * Math.PI) / 180);
// Paletas em que o ponto amarelo ou o VC verde somem no próprio papel.
const PALETAS_COM_PLACA_DA_MARCA: ReadonlySet<PaletaCartaz> = new Set(["lima", "sol"]);

export function marcaPrecisaDePlaca(paleta: PaletaCartaz) {
  return PALETAS_COM_PLACA_DA_MARCA.has(paleta);
}

export function familiaDaMarca(): string {
  if (typeof document === "undefined") return '"Mitr", system-ui, sans-serif';
  const raiz = getComputedStyle(document.documentElement);
  const sans = raiz.getPropertyValue("--font-sans").trim() || raiz.fontFamily;
  if (!sans) return '"Mitr", system-ui, sans-serif';
  return sans.includes("Mitr") ? sans : `${sans}, "Mitr", system-ui, sans-serif`;
}

/** Garante a face Mitr 700 antes de medir e desenhar a marca. Devolve true
 *  quando precisou carregar agora, e o chamador deve redesenhar. */
export async function garantirFonteMarca(): Promise<boolean> {
  if (typeof document === "undefined" || !document.fonts?.load) return false;
  const fonte = `700 24px ${familiaDaMarca()}`;
  if (document.fonts.check?.(fonte)) return false;
  try {
    const faces = await document.fonts.load(fonte, "REALIZA.VC");
    return faces.length > 0;
  } catch {
    return false;
  }
}

export type OpcoesMarcaRealiza = {
  x: number;
  y: number;
  tamanho: number;
  alinhamento: "left" | "center" | "right";
  /** Cor de "REALIZA": tinta do cartaz. O ponto e o VC nunca mudam. */
  corTexto: string;
  fonte?: string;
  /** Placa escura atrás da marca, para papéis amarelo ou verde. */
  placa?: boolean;
};

const PARTES_DA_MARCA = ["REALIZA", ".", "VC"] as const;

function fonteDaMarca(tamanho: number, fonte: string) {
  return `700 ${tamanho}px ${fonte}`;
}

/** Largura que a marca ocupa (inclui a sobra da inclinação à direita). */
export function larguraDaMarcaRealiza(
  ctx: CanvasRenderingContext2D,
  tamanho: number,
  fonte = familiaDaMarca(),
) {
  ctx.font = fonteDaMarca(tamanho, fonte);
  const texto = PARTES_DA_MARCA.reduce((soma, parte) => soma + ctx.measureText(parte).width, 0);
  return texto + INCLINACAO_MARCA * tamanho * 0.72;
}

/** Marca do Instituto em texto: REALIZA + ponto amarelo + VC verde, Mitr 700
 *  inclinada, como /logo-realiza.png e o rodapé do site. */
export function desenharMarcaRealiza(ctx: CanvasRenderingContext2D, o: OpcoesMarcaRealiza) {
  const fonte = o.fonte ?? familiaDaMarca();
  const largura = larguraDaMarcaRealiza(ctx, o.tamanho, fonte);
  const inicio =
    o.alinhamento === "left" ? o.x : o.alinhamento === "center" ? o.x - largura / 2 : o.x - largura;
  ctx.save();
  if (o.placa) {
    const lateral = o.tamanho * 0.42;
    ctx.fillStyle = MARCA.tinta;
    ctx.beginPath();
    ctx.roundRect(
      inicio - lateral,
      o.y - o.tamanho * 0.98,
      largura + lateral * 2,
      o.tamanho * 1.46,
      o.tamanho * 0.3,
    );
    ctx.fill();
  }
  ctx.font = fonteDaMarca(o.tamanho, fonte);
  ctx.textAlign = "left";
  ctx.transform(1, 0, -INCLINACAO_MARCA, 1, INCLINACAO_MARCA * o.y, 0);
  const cores = [o.placa ? MARCA.papel : o.corTexto, COR_PONTO_MARCA, COR_VC_MARCA];
  let cursor = inicio;
  PARTES_DA_MARCA.forEach((parte, i) => {
    ctx.fillStyle = cores[i];
    ctx.fillText(parte, cursor, o.y);
    cursor += ctx.measureText(parte).width;
  });
  ctx.restore();
}

let grao: HTMLCanvasElement | null = null;
function textura(ctx: CanvasRenderingContext2D) {
  if (!grao) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 96;
    const g = tile.getContext("2d");
    if (!g) return;
    const pixels = g.createImageData(96, 96);
    let seed = 307;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const valor = seed >>> 24;
      pixels.data.set([valor, valor, valor, 255], i);
    }
    g.putImageData(pixels, 0, 0);
    grao = tile;
  }
  const padrao = ctx.createPattern(grao, "repeat");
  if (padrao) {
    ctx.save();
    ctx.fillStyle = padrao;
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = 0.21;
    ctx.fillRect(0, 0, 540, 960);
    ctx.restore();
  }
}

export function desenharFundoMatriz(
  ctx: CanvasRenderingContext2D,
  h: number,
  matriz: MatrizVidro,
  cores: (typeof PALETAS)[Paleta],
  intensidadeDaLuz = 0.72,
) {
  const { papel, banho, luz } = cores;
  ctx.fillStyle = papel;
  ctx.fillRect(0, 0, 540, h);
  ctx.save();
  ctx.scale(540 / 100, h / 100);
  const chapa = MATRIZES[matriz];
  const gradiente = ctx.createLinearGradient(3, 92, 93, 4);
  gradiente.addColorStop(0, banho);
  gradiente.addColorStop(0.55, papel);
  gradiente.addColorStop(1, banho);
  const base = new Path2D(chapa.banho);
  const reflexo = new Path2D(chapa.luz);
  ctx.lineJoin = "round";
  for (let i = 7; i > 0; i--) {
    ctx.globalAlpha = 0.045;
    ctx.lineWidth = i * 1.1;
    ctx.strokeStyle = banho;
    ctx.stroke(base);
  }
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = gradiente;
  ctx.fill(base, "evenodd");
  ctx.globalAlpha = intensidadeDaLuz;
  ctx.fillStyle = luz;
  ctx.fill(reflexo, "evenodd");
  ctx.restore();
  textura(ctx);
}

function fundo(ctx: CanvasRenderingContext2D, h: number, modelo: ModeloCartaz, cores: ReturnType<typeof tintaDoCartaz>) {
  desenharFundoMatriz(ctx, h, MODELOS[modelo].matriz, cores);
}

export function quebrarLinhasCartaz(ctx: CanvasRenderingContext2D, frase: string, max: number) {
  const lista: string[] = [];
  for (const palavra of frase.trim().split(/\s+/)) {
    const i = lista.length - 1;
    if (i >= 0 && ctx.measureText(lista[i] + " " + palavra).width <= max)
      lista[i] += " " + palavra;
    else lista.push(palavra);
  }
  return lista;
}
const linhas = quebrarLinhasCartaz;

let prisma: HTMLImageElement | undefined;
export function prismaDoCartaz() {
  if (!prisma) {
    prisma = new Image();
    prisma.src = "/banners/retrospectiva-prisma.webp";
  }
  return prisma;
}

// Mesmo recorte do border-image do banner: cantos de 60px, impressos a 30px.
export function imprimirPrisma(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const sx = [0, 60, img.naturalWidth - 60, img.naturalWidth];
  const sy = [0, 60, img.naturalHeight - 60, img.naturalHeight];
  const dx = [0, 30, w - 30, w];
  const dy = [0, 30, h - 30, h];
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      if (x === 1 && y === 1) continue;
      ctx.drawImage(img, sx[x], sy[y], sx[x+1]-sx[x], sy[y+1]-sy[y],
        dx[x], dy[y], dx[x+1]-dx[x], dy[y+1]-dy[y]);
    }
  }
}

/** O canvas selecionado é tanto a prova na tela quanto a fonte do PNG. */
export function imprimirCartaz(
  canvas: HTMLCanvasElement,
  dados: DadosStories,
  escolhido: EncontroStory | null,
  escolha: PreferenciasCartaz,
  escala = 2,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const tempo = medidaDeTempo(dados.minutosEmDupla);
  const unidadeTempo = tempo && tempo.curto !== String(tempo.valor) ? "em dupla" : tempo?.legenda;
  const id = escolha.modelo;
  const cores = tintaDoCartaz(id, escolha.cores);
  const quadrado = escolha.formato === "1:1";
  const w = 540,
    h = quadrado ? 540 : 960,
    margem = 38;
  canvas.width = Math.round(w * escala);
  canvas.height = Math.round(h * escala);
  ctx.scale(canvas.width / w, canvas.height / h);
  // Como na capa do banner, o papel termina 12px antes do limite do halo.
  // O contorno arredondado pertence ao papel, não recorta a luz externa.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 16);
  ctx.clip();
  fundo(ctx, h, id, cores);
  const fontes = getComputedStyle(document.documentElement);
  const sans = fontes.fontFamily || "system-ui, sans-serif";
  const mono = fontes.getPropertyValue("--font-jbmono").trim() || "ui-monospace, monospace";
  const acento = cores.acento;
  const memoria = escolhido ?? dados.encontros[0];
  const temAssunto = escolha.lembranca && memoria?.tema;
  const top = dados.conversas.assuntos[0];
  const perfil = dados.conversas.persona;
  const x = margem,
    meio = w / 2,
    largura = w - margem * 2;
  function texto(
    s: string,
    px: number,
    py: number,
    fonte: string,
    cor: string = cores.tinta,
    max = largura,
  ) {
    if (!ctx) return;
    ctx.font = fonte;
    ctx.fillStyle = cor;
    ctx.fillText(s, px, py, max);
  }
  function pequena(s: string, px: number, py: number, max = largura) {
    texto(s, px, py, `500 ${quadrado ? 14 : 17}px ${mono}`, cores.tinta, max);
  }
  function paragrafo(
    s: string,
    centroY: number,
    tam: number,
    max: number,
    leve = false,
  ) {
    if (!ctx) return;
    let partes: string[] = [];
    let tamanho = tam;
    for (; tamanho >= 14; tamanho -= 2) {
      ctx.font = `${leve ? "400" : "500"} ${tamanho}px ${sans}`;
      partes = linhas(ctx, s, max);
      if (partes.length * tamanho * 1.05 <= h * 0.205) break;
    }
    ctx.textAlign = "center";
    partes.forEach((l, i) =>
      texto(
        l,
        meio,
        centroY + (i - (partes.length - 1) / 2) * tamanho * 1.08,
        ctx!.font,
        cores.tinta,
        max,
      ),
    );
    ctx.textAlign = "left";
  }
  function regra(y: number) {
    if (!ctx) return;
    ctx.save();
    ctx.strokeStyle = cores.tinta;
    ctx.globalAlpha = 0.41;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(w - x, y);
    ctx.stroke();
    ctx.restore();
  }
  const tamMarca = 20;
  const larguraMarca = larguraDaMarcaRealiza(ctx, tamMarca);
  desenharMarcaRealiza(ctx, {
    x,
    y: quadrado ? 37 : 55,
    tamanho: tamMarca,
    alinhamento: "left",
    corTexto: cores.tinta,
    placa: marcaPrecisaDePlaca(escolha.cores?.[id] ?? MODELOS[id].paleta),
  });
  if (escolha.nome && dados.nome) {
    ctx.textAlign = "right";
    pequena(dados.nome, w - x, quadrado ? 36 : 54, Math.min(235, largura - larguraMarca - 40));
    ctx.textAlign = "left";
  }
  if (id === "resumo") {
    texto("Minha jornada", x, h * 0.233, `600 ${quadrado ? 53 : 75}px ${sans}`);
    texto(
      "em dupla.",
      x,
      h * 0.35,
      `400 ${quadrado ? 77 : 108}px ${sans}`,
      acento,
    );
    for (const [i, [valor, unidade]] of [
      [dados.encontrosRealizados, "encontros"],
      ...(tempo ? [[tempo.curto, unidadeTempo]] : []),
    ].entries()) {
      const coluna = x + i * 235;
      texto(
        String(valor),
        coluna,
        h * 0.52,
        `600 ${quadrado ? 66 : 94}px ${sans}`,
        cores.tinta,
        210,
      );
      pequena(String(unidade), coluna, h * 0.52 + (quadrado ? 21 : 31), 210);
    }
    regra(h * 0.605);
    if (perfil || top) {
      pequena(perfil ? "NOSSO PERFIL" : "NOSSO ASSUNTO", x, h * 0.676);
      texto(
        perfil?.nome ?? top.tema,
        x,
        h * 0.741,
        `400 ${quadrado ? 34 : 49}px ${sans}`,
        acento,
      );
    }
    if (temAssunto || top) {
      pequena(
        temAssunto
          ? escolhido
            ? "A LEMBRANÇA QUE EU LEVO"
            : "A PRIMEIRA CONVERSA"
          : "TEMA EM DESTAQUE",
        x,
        h * 0.812,
      );
      texto(
        temAssunto || top.tema,
        x,
        h * 0.872,
        `500 ${quadrado ? 23 : 36}px ${sans}`,
      );
    }
  } else if (id === "tempo" || id === "data") {
    const data = dados.encontros[0]?.dataCurta ?? "";
    const [dia, mes] = data.split(" de ");
    ctx.textAlign = "center";
    pequena(
      id === "tempo" ? "O TEMPO QUE FOI NOSSO" : "MINHA PRIMEIRA CONVERSA",
      meio,
      h * 0.285,
    );
    texto(
      id === "tempo" ? (tempo?.curto ?? "") : dia,
      meio,
      h * 0.565,
      `600 ${quadrado ? 152 : 216}px ${sans}`,
    );
    texto(
      id === "tempo" ? (unidadeTempo ?? "") : mes ? "de " + mes : "",
      meio,
      h * 0.675,
      `400 ${quadrado ? 47 : 62}px ${sans}`,
      acento,
    );
    pequena(
      id === "tempo"
        ? `Em ${dados.encontrosRealizados} encontros.`
        : "Meu começo no Realiza.",
      meio,
      h * 0.825,
    );
    ctx.textAlign = "left";
  } else if (id === "lembranca" && memoria) {
    pequena(
      escolhido ? "O ENCONTRO QUE EU GUARDO" : "A PRIMEIRA CONVERSA",
      x,
      h * 0.25,
    );
    const frase = temAssunto || `Encontro ${memoria.numero}`;
    desenharCirculoCanetaCanvas(
      ctx,
      meio,
      h * 0.5,
      482,
      h * 0.234,
      acento,
      2.3,
    );
    paragrafo(frase, h * 0.52, quadrado ? 45 : 61, 385, true);
    ctx.textAlign = "center";
    texto(
      memoria.dataCurta,
      meio,
      h * 0.758,
      `500 ${quadrado ? 27 : 39}px ${sans}`,
    );
    pequena(
      `ENCONTRO ${String(memoria.numero).padStart(2, "0")}`,
      meio,
      h * 0.826,
    );
    ctx.textAlign = "left";
  } else if (id === "combinados") {
    const n = dados.combinados.filter(c => c.status === "feito").length;
    pequena("DA CONVERSA PARA A PRÁTICA", x, h * .235);
    texto(String(n), x, h * .61, `600 ${quadrado ? 162 : 226}px ${sans}`, cores.tinta, 278);
    ctx.strokeStyle = acento;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = quadrado ? 12 : 15;
    ctx.beginPath();
    ctx.moveTo(318, h * .52);
    ctx.quadraticCurveTo(337, h * .54, 352, h * .565);
    ctx.quadraticCurveTo(393, h * .48, 461, h * .383);
    ctx.stroke();
    texto(n === 1 ? "combinado" : "combinados", x, h * .737, `400 ${quadrado ? 53 : 71}px ${sans}`, acento);
    texto(n === 1 ? "que saiu do papel." : "que saíram do papel.", x, h * .826, `500 ${quadrado ? 31 : 42}px ${sans}`);
  } else if (id === "assuntos") {
    texto(
      "Deu assunto.",
      x,
      h * 0.29,
      `400 ${quadrado ? 68 : 83}px ${sans}`,
      acento,
    );
    pequena(
      `${dados.conversas.assuntos.length} TEMAS NAS CONVERSAS`,
      x,
      h * 0.368,
    );
    dados.conversas.assuntos.slice(0, 3).forEach((a, i) => {
      const y = h * (0.49 + i * 0.14);
      regra(y - (quadrado ? 26 : 42));
      texto(
        a.tema,
        x,
        y + 4,
        `500 ${quadrado ? 26 : 34}px ${sans}`,
        cores.tinta,
        largura - 88,
      );
      ctx.textAlign = "right";
      pequena(`${a.encontros}×`, w - x, y + 3, 72);
      ctx.textAlign = "left";
    });
  } else if (id === "perfil" && perfil) {
    const lado = quadrado ? 106 : 180;
    ctx.save();
    ctx.translate(meio - lado / 2, h * 0.155);
    ctx.scale(lado / 96, lado / 96);
    ctx.strokeStyle = acento;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D(tracoDoPerfil(perfil.id)));
    ctx.restore();
    ctx.textAlign = "center";
    pequena("O PERFIL DA NOSSA DUPLA", meio, h * 0.456);
    texto(
      perfil.nome,
      meio,
      h * 0.595,
      `400 ${quadrado ? 67 : 86}px ${sans}`,
      acento,
    );
    paragrafo(perfil.frase, h * 0.75, quadrado ? 21 : 27, 410);
  }
  regra(h * 0.918);
  pequena(dados.periodo, x, h * 0.963, 295);
  ctx.textAlign = "right";
  pequena(dados.turma.split("·")[0].trim(), w - x, h * 0.963, 145);
  ctx.textAlign = "left";
  ctx.restore();
  const moldura = prismaDoCartaz();
  if (!moldura.complete || !moldura.naturalWidth) return false;
  imprimirPrisma(ctx, moldura, w, h);
  return true;
}
