import { desenharCirculoCanetaCanvas } from "./circulo-caneta";
import { tracoDoPerfil } from "./emblemas";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";

const MODELOS = {
  resumo: {
    nome: "Meu ano em dupla",
    papel: "#1d1931",
    banho: "#8971df",
    luz: "#caef96",
    tinta: "#fff6e6",
    angulo: -0.12,
  },
  tempo: {
    nome: "Nosso tempo",
    papel: "#2b1723",
    banho: "#b74e68",
    luz: "#ffb676",
    tinta: "#fff2dd",
    angulo: 0.35,
  },
  lembranca: {
    nome: "Uma lembrança",
    papel: "#f2dec7",
    banho: "#d88e99",
    luz: "#f4bc80",
    tinta: "#3c2132",
    angulo: -0.28,
  },
  assuntos: {
    nome: "Deu assunto",
    papel: "#142b30",
    banho: "#468e98",
    luz: "#b3e6d3",
    tinta: "#eff6e8",
    angulo: 0.61,
  },
  perfil: {
    nome: "Nosso perfil",
    papel: "#2c1834",
    banho: "#ad509a",
    luz: "#ffd08a",
    tinta: "#fff0e3",
    angulo: -0.4,
  },
  data: {
    nome: "A primeira data",
    papel: "#291c27",
    banho: "#bf718a",
    luz: "#ffd0a0",
    tinta: "#fff1e4",
    angulo: 0.18,
  },
} as const;
export type ModeloCartaz = keyof typeof MODELOS;
export type PreferenciasCartaz = {
  modelo: ModeloCartaz;
  formato: "9:16" | "1:1";
  nome: boolean;
  lembranca: boolean;
};
export const CARTAZ_INICIAL: PreferenciasCartaz = {
  modelo: "resumo",
  formato: "9:16",
  nome: true,
  lembranca: true,
};

export function modelosDaEdicao(dados: RetroDemoDados) {
  const ids: ModeloCartaz[] = dados.comecando
    ? ["data", "lembranca"]
    : ["resumo", "tempo"];
  if (!dados.comecando) {
    if (dados.encontros.length) ids.push("lembranca");
    if (dados.conversas.assuntos.length) ids.push("assuntos");
    if (dados.conversas.persona) ids.push("perfil");
  }
  return ids.map((id) => ({ id, nome: MODELOS[id].nome }));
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

function fundo(ctx: CanvasRenderingContext2D, h: number, modelo: ModeloCartaz) {
  const { papel, banho, luz, angulo } = MODELOS[modelo];
  ctx.fillStyle = papel;
  ctx.fillRect(0, 0, 540, h);
  ctx.save();
  ctx.translate(270, h / 2);
  ctx.rotate(angulo);
  for (const sinal of [-1, 1]) {
    ctx.save();
    ctx.scale(1, sinal);
    const y = h * 0.48;
    const curva = new Path2D();
    curva.moveTo(-490, y + 45);
    curva.bezierCurveTo(-140, y + 92, -58, y - h * 0.29, 100, y - h * 0.16);
    curva.bezierCurveTo(188, y - h * 0.06, 340, y + 40, 505, y - 25);
    for (let i = 16; i > 0; i--) {
      ctx.strokeStyle = i > 4 ? banho : luz;
      ctx.globalAlpha = i > 4 ? 0.065 : 0.105;
      ctx.lineWidth = i * h * 0.009;
      ctx.stroke(curva);
    }
    ctx.restore();
  }
  ctx.restore();
  textura(ctx);
}

function linhas(ctx: CanvasRenderingContext2D, frase: string, max: number) {
  const lista: string[] = [];
  for (const palavra of frase.trim().split(/\s+/)) {
    const i = lista.length - 1;
    if (i >= 0 && ctx.measureText(lista[i] + " " + palavra).width <= max)
      lista[i] += " " + palavra;
    else lista.push(palavra);
  }
  return lista;
}

/** O canvas selecionado é tanto a prova na tela quanto a fonte do PNG. */
export function imprimirCartaz(
  canvas: HTMLCanvasElement,
  dados: RetroDemoDados,
  escolhido: EncontroRetroDemo | null,
  escolha: PreferenciasCartaz,
  escala = 2,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const id = escolha.modelo;
  const cores = MODELOS[id];
  const quadrado = escolha.formato === "1:1";
  const w = 540,
    h = quadrado ? 540 : 960,
    margem = 38;
  canvas.width = Math.round(w * escala);
  canvas.height = Math.round(h * escala);
  ctx.scale(canvas.width / w, canvas.height / h);
  fundo(ctx, h, id);
  const sans =
    getComputedStyle(document.documentElement).fontFamily ||
    "system-ui, sans-serif";
  const serif = "Georgia, serif";
  const mono = "ui-monospace, monospace";
  const acento = id === "lembranca" ? "#76374d" : cores.luz;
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
    italico = false,
  ) {
    if (!ctx) return;
    let partes: string[] = [];
    let tamanho = tam;
    for (; tamanho >= 14; tamanho -= 2) {
      ctx.font = `${italico ? "italic" : "500"} ${tamanho}px ${italico ? serif : sans}`;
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
  texto("Realiza.vc", x, quadrado ? 37 : 55, `600 20px ${sans}`);
  if (escolha.nome && dados.nome) {
    ctx.textAlign = "right";
    pequena(dados.nome, w - x, quadrado ? 36 : 54, 235);
    ctx.textAlign = "left";
  }
  if (id === "resumo") {
    texto("Meu ano", x, h * 0.233, `600 ${quadrado ? 53 : 75}px ${sans}`);
    texto(
      "em dupla.",
      x,
      h * 0.35,
      `italic ${quadrado ? 77 : 108}px ${serif}`,
      acento,
    );
    for (const [i, [valor, unidade]] of [
      [dados.encontrosRealizados, "encontros"],
      [dados.horasEmDupla, "horas em dupla"],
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
        `italic ${quadrado ? 34 : 49}px ${serif}`,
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
      id === "tempo" ? String(dados.horasEmDupla) : dia,
      meio,
      h * 0.565,
      `600 ${quadrado ? 152 : 216}px ${sans}`,
    );
    texto(
      id === "tempo" ? "horas em dupla" : mes ? "de " + mes : "",
      meio,
      h * 0.675,
      `italic ${quadrado ? 47 : 62}px ${serif}`,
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
  } else if (id === "assuntos") {
    texto(
      "Deu assunto.",
      x,
      h * 0.29,
      `italic ${quadrado ? 68 : 83}px ${serif}`,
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
      `italic ${quadrado ? 67 : 86}px ${serif}`,
      acento,
    );
    paragrafo(perfil.frase, h * 0.75, quadrado ? 21 : 27, 410);
  }
  regra(h * 0.918);
  pequena(dados.periodo, x, h * 0.963, 295);
  ctx.textAlign = "right";
  pequena(dados.turma.split("·")[0].trim(), w - x, h * 0.963, 145);
  ctx.textAlign = "left";
  return true;
}
