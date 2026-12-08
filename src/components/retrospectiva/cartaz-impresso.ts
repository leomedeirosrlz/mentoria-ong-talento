import { desenharCirculoCanetaCanvas } from "./circulo-caneta";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";

export const TIRAGENS = [
  { nome: "Lima", papel: "#e2f29c", tinta: "#202b26", caneta: "#934122" },
  { nome: "Noite", papel: "#28243e", tinta: "#fff1dd", caneta: "#ffad90" },
  { nome: "Papel", papel: "#f5ecd5", tinta: "#263226", caneta: "#a23a25" },
] as const;

export interface PreferenciasCartaz {
  tiragem: number;
  formato: "9:16" | "1:1";
  destaque: "lembranca" | "encontros" | "horas";
  nome: boolean;
  lembranca: boolean;
}

export const CARTAZ_INICIAL: PreferenciasCartaz = {
  tiragem: 0,
  formato: "9:16",
  destaque: "lembranca",
  nome: true,
  lembranca: true,
};

function linhas(ctx: CanvasRenderingContext2D, texto: string, largura: number) {
  const saida: string[] = [];
  let atual = "";
  for (const palavra of texto.trim().split(/\s+/)) {
    const proxima = atual ? `${atual} ${palavra}` : palavra;
    if (atual && ctx.measureText(proxima).width > largura) {
      saida.push(atual);
      atual = palavra;
    } else atual = proxima;
  }
  if (atual) saida.push(atual);
  return saida;
}

function faixaImpressa(
  ctx: CanvasRenderingContext2D,
  tinta: string,
  quadrado: boolean,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(322, 0, 218, quadrado ? 144 : 236);
  ctx.clip();
  ctx.translate(340, quadrado ? -51 : 0);
  ctx.rotate(-0.09);
  ctx.fillStyle = tinta;
  for (let i = 0; i < 9; i++) {
    const curva = (t: number) => [
      12 + t * 89,
      -40,
      -7 + t * 72,
      52 + t * 4,
      33 + t * 93,
      109 - t * 18,
      88 + t * 40,
      104 - t * 46,
      142 + t * 22,
      101 - t * 55,
      117 + t * 35,
      217 - t * 78,
      233,
      201 - t * 73,
    ];
    const a = curva(i / 9),
      b = curva((i + 0.57) / 9);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.bezierCurveTo(a[2], a[3], a[4], a[5], a[6], a[7]);
    ctx.bezierCurveTo(a[8], a[9], a[10], a[11], a[12], a[13]);
    ctx.lineTo(b[12], b[13]);
    ctx.bezierCurveTo(b[10], b[11], b[8], b[9], b[6], b[7]);
    ctx.bezierCurveTo(b[4], b[5], b[2], b[3], b[0], b[1]);
    ctx.fill();
  }
  ctx.restore();
}

// Uma única matriz de impressão para a tela, o download e a folha de compartilhamento.
export function imprimirCartaz(
  canvas: HTMLCanvasElement,
  dados: RetroDemoDados,
  escolhido: EncontroRetroDemo | null,
  escolha: PreferenciasCartaz,
) {
  const contexto = canvas.getContext("2d");
  if (!contexto) return false;
  const ctx = contexto;
  const quadrado = escolha.formato === "1:1";
  const h = quadrado ? 540 : 960,
    w = 540;
  canvas.width = w * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);
  const { papel, tinta, caneta } = TIRAGENS[escolha.tiragem];
  ctx.fillStyle = papel;
  ctx.fillRect(0, 0, w, h);
  faixaImpressa(ctx, tinta, quadrado);
  const style = getComputedStyle(document.documentElement);
  const sans = style.fontFamily || "system-ui, sans-serif";
  const mono =
    style.getPropertyValue("--font-mono").trim() || "ui-monospace, monospace";
  const serif = "Georgia, serif";
  const memoria = escolha.lembranca
    ? dados.comecando
      ? dados.encontros[0]
      : escolhido
    : null;
  const principalMemoria =
    !dados.comecando && escolha.destaque === "lembranca" && memoria != null;
  const grandeHoras = escolha.destaque !== "encontros";
  const tema = memoria?.tema || memoria?.dataCurta || "";
  const pad = 38;

  function texto(
    valor: string,
    x: number,
    y: number,
    fonte: string,
    cor: string = tinta,
    max?: number,
  ) {
    ctx.fillStyle = cor;
    ctx.font = fonte;
    if (max === undefined) ctx.fillText(valor, x, y);
    else ctx.fillText(valor, x, y, max);
  }
  function regra(y: number) {
    ctx.save();
    ctx.globalAlpha = 0.46;
    ctx.strokeStyle = tinta;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(w - pad, y);
    ctx.stroke();
    ctx.restore();
  }
  function encontroCirculado(
    x: number,
    y: number,
    largura: number,
    tamanho: number,
    alturaMax: number,
  ) {
    if (!memoria) return;
    let grupo: string[];
    do {
      ctx.font = `italic ${tamanho}px ${serif}`;
      grupo = linhas(ctx, tema || `Encontro ${memoria.numero}`, largura - 48);
      if (grupo.length * tamanho * 0.98 <= alturaMax || tamanho <= 18) break;
      tamanho -= 2;
    } while (true);
    const alturaLinha = tamanho * 1.01,
      altura = grupo.length * alturaLinha;
    const larguraTinta = Math.min(
      largura,
      Math.max(...grupo.map((l) => ctx.measureText(l).width), 54) + 68,
    );
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.035);
    desenharCirculoCanetaCanvas(
      ctx,
      0,
      0,
      larguraTinta,
      altura + 42,
      caneta,
      2.7,
    );
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = tinta;
    grupo.forEach((l, i) =>
      ctx.fillText(
        l,
        x,
        y + (i - (grupo.length - 1) / 2) * alturaLinha + tamanho * 0.03,
        largura - 38,
      ),
    );
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
  function metrica(valor: number, rotulo: string, x: number, y: number) {
    texto(
      String(valor),
      x,
      y,
      `600 ${quadrado ? 56 : 81}px ${sans}`,
      tinta,
      192,
    );
    texto(
      rotulo,
      x + 2,
      y + (quadrado ? 22 : 33),
      `500 ${quadrado ? 18 : 20}px ${sans}`,
      tinta,
      204,
    );
  }

  texto("Realiza.vc", pad, quadrado ? 35 : 52, `600 19px ${sans}`);
  const primeira = dados.comecando ? "Meu primeiro" : "Meu ano";
  const segunda = dados.comecando ? "encontro" : "no Realiza";
  const yTitulo = quadrado ? 86 : 138;
  texto(
    primeira,
    pad - 3,
    yTitulo,
    `600 ${quadrado ? 48 : 70}px ${sans}`,
    tinta,
    334,
  );
  texto(
    segunda,
    pad - 3,
    yTitulo + (quadrado ? 47 : 71),
    `italic ${quadrado ? 56 : 84}px ${serif}`,
    tinta,
    365,
  );
  if (escolha.nome && dados.nome)
    texto(
      dados.nome,
      pad,
      yTitulo + (quadrado ? 72 : 111),
      `500 ${quadrado ? 15 : 20}px ${mono}`,
      caneta,
      370,
    );

  if (principalMemoria && memoria) {
    const y = quadrado ? 248 : 466;
    ctx.textAlign = "center";
    texto(
      `O ENCONTRO QUE EU GUARDO · ${String(memoria.numero).padStart(2, "0")}`,
      w / 2,
      quadrado ? 183 : 331,
      `600 ${quadrado ? 12 : 16}px ${mono}`,
      tinta,
      w - pad * 2,
    );
    ctx.textAlign = "left";
    encontroCirculado(w / 2, y, 475, quadrado ? 41 : 66, quadrado ? 88 : 150);
    ctx.textAlign = "center";
    texto(
      memoria.dataCurta,
      w / 2,
      quadrado ? 323 : 587,
      `400 ${quadrado ? 14 : 18}px ${mono}`,
    );
    ctx.textAlign = "left";
    regra(quadrado ? 355 : 660);
    metrica(dados.encontrosRealizados, "encontros", pad, quadrado ? 422 : 775);
    metrica(
      dados.horasEmDupla,
      "horas em dupla",
      w * 0.52,
      quadrado ? 422 : 775,
    );
  } else {
    const numero = dados.comecando
      ? String(dados.encontros[0]?.numero ?? 1)
      : String(grandeHoras ? dados.horasEmDupla : dados.encontrosRealizados);
    const yNumero = quadrado ? 301 : 509;
    const alturaNumero = quadrado ? 145 : 213;
    ctx.textAlign = "center";
    if (dados.comecando)
      desenharCirculoCanetaCanvas(
        ctx,
        w / 2,
        yNumero - alturaNumero * 0.31,
        quadrado ? 160 : 228,
        alturaNumero * 0.93,
        caneta,
        3,
      );
    texto(
      numero,
      w / 2,
      yNumero,
      `600 ${alturaNumero}px ${sans}`,
      tinta,
      w - 2 * pad,
    );
    texto(
      dados.comecando
        ? (memoria?.dataCurta ?? "")
        : grandeHoras
          ? "horas em dupla"
          : "encontros",
      w / 2,
      yNumero + (quadrado ? 31 : 58),
      `italic ${quadrado ? 31 : 47}px ${serif}`,
      tinta,
      450,
    );
    ctx.textAlign = "left";
    regra(quadrado ? 357 : 651);
    if (!dados.comecando) {
      metrica(
        grandeHoras ? dados.encontrosRealizados : dados.horasEmDupla,
        grandeHoras ? "encontros" : "horas em dupla",
        pad,
        quadrado ? 422 : 773,
      );
    }
    if (memoria) {
      const largura = dados.comecando ? w - 2 * pad : 240;
      const x = dados.comecando ? w / 2 : 373;
      ctx.textAlign = "center";
      texto(
        dados.comecando
          ? "A PRIMEIRA CONVERSA"
          : `ENCONTRO ${String(memoria.numero).padStart(2, "0")}`,
        x,
        quadrado ? 379 : 703,
        `500 ${quadrado ? 12 : 15}px ${mono}`,
        tinta,
        largura,
      );
      ctx.textAlign = "left";
      encontroCirculado(
        x,
        quadrado ? 429 : 785,
        largura,
        dados.comecando ? (quadrado ? 30 : 45) : quadrado ? 25 : 34,
        quadrado ? 62 : 105,
      );
    }
  }

  regra(h - (quadrado ? 49 : 79));
  texto(
    dados.periodo,
    pad,
    h - (quadrado ? 24 : 40),
    `500 ${quadrado ? 14 : 17}px ${mono}`,
    tinta,
    318,
  );
  const turma = dados.turma.split("·")[0]?.trim();
  if (turma) {
    ctx.textAlign = "right";
    texto(
      turma,
      w - pad,
      h - (quadrado ? 24 : 40),
      `500 ${quadrado ? 14 : 17}px ${mono}`,
      tinta,
      135,
    );
    ctx.textAlign = "left";
  }
  return true;
}
