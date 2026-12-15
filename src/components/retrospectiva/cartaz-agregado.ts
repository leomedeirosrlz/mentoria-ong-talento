import type { MatrizVidro } from "@/lib/retrospectiva-shader/matrizes";
import type { CartaoEdicao } from "@/lib/retrospectiva-edicao-cenas";
import type { DestaquesCartaoAgregado } from "@/lib/retrospectiva-agregada-telas";
import {
  desenharFundoMatriz,
  imprimirPrisma,
  ORDEM_PALETAS_CARTAZ,
  PALETAS_CARTAZ,
  prismaDoCartaz,
  quebrarLinhasCartaz,
  type PaletaCartaz,
} from "./cartaz-impresso";

// Cartaz impresso da edição agregada (S1-safe):
// - Zero menção a "em dupla", contagem de duplas/jornadas ou sinal de rematch.
// - No recorte mentor, `payload.nome` é null por tipagem e nunca há nome de jovem
//   nem temas privados da jovem em nenhum modelo desenhado.

const MODELOS_AGREGADOS = {
  jornada: {
    nomeJovem: "Minha jornada",
    nomeMentor: "Minha prática",
    paletaJovem: "lima" as PaletaCartaz,
    paletaMentor: "mata" as PaletaCartaz,
    matriz: "capa" as MatrizVidro,
  },
  travessia: {
    nomeJovem: "Minha travessia",
    nomeMentor: "Ciclo na mentoria",
    paletaJovem: "folha" as PaletaCartaz,
    paletaMentor: "petroleo" as PaletaCartaz,
    matriz: "travessia" as MatrizVidro,
  },
  combinados: {
    nomeJovem: "Do papel",
    nomeMentor: "Da conversa à prática",
    paletaJovem: "mata" as PaletaCartaz,
    paletaMentor: "folha" as PaletaCartaz,
    matriz: "dobras" as MatrizVidro,
  },
  temas: {
    nomeJovem: "O que moveu",
    nomeMentor: "O que moveu",
    paletaJovem: "petroleo" as PaletaCartaz,
    paletaMentor: "petroleo" as PaletaCartaz,
    matriz: "afinidade" as MatrizVidro,
  },
} as const;

export type ModeloCartazAgregado = keyof typeof MODELOS_AGREGADOS;

export type PreferenciasCartazAgregado = {
  modelo: ModeloCartazAgregado;
  formato: "9:16" | "1:1";
  /** Ignorado estruturalmente quando payload.papel === "mentor" (S1). */
  nome: boolean;
  cores?: Partial<Record<ModeloCartazAgregado, PaletaCartaz>>;
};

export const CARTAZ_AGREGADO_INICIAL: PreferenciasCartazAgregado = {
  modelo: "jornada",
  formato: "9:16",
  nome: true,
};

function paletaPadrao(
  modelo: ModeloCartazAgregado,
  papel: CartaoEdicao["papel"],
): PaletaCartaz {
  return papel === "mentor"
    ? MODELOS_AGREGADOS[modelo].paletaMentor
    : MODELOS_AGREGADOS[modelo].paletaJovem;
}

export function tintaDoCartazAgregado(
  modelo: ModeloCartazAgregado,
  papel: CartaoEdicao["papel"],
  cores?: PreferenciasCartazAgregado["cores"],
) {
  return PALETAS_CARTAZ[cores?.[modelo] ?? paletaPadrao(modelo, papel)];
}

export function trocarTintaAgregada(
  modelo: ModeloCartazAgregado,
  papel: CartaoEdicao["papel"],
  cores: PreferenciasCartazAgregado["cores"],
) {
  const atual = cores?.[modelo] ?? paletaPadrao(modelo, papel);
  const proxima =
    ORDEM_PALETAS_CARTAZ[
      (ORDEM_PALETAS_CARTAZ.indexOf(atual) + 1) % ORDEM_PALETAS_CARTAZ.length
    ];
  return { ...cores, [modelo]: proxima };
}

export function modelosDoCartazAgregado(
  payload: CartaoEdicao,
  destaques: DestaquesCartaoAgregado,
): Array<{ id: ModeloCartazAgregado; nome: string }> {
  const ids: ModeloCartazAgregado[] = ["jornada", "travessia"];
  if (destaques.combinadosFeitos > 0) ids.push("combinados");
  if (payload.papel === "jovem" && destaques.temasDestaque.length > 0) {
    ids.push("temas");
  }
  return ids.map((id) => ({
    id,
    nome:
      payload.papel === "mentor"
        ? MODELOS_AGREGADOS[id].nomeMentor
        : MODELOS_AGREGADOS[id].nomeJovem,
  }));
}

function formatarMesAno(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(data);
}

export function formatarPeriodoCartaz(
  periodo: CartaoEdicao["periodo"],
): string {
  const a = formatarMesAno(periodo.inicio);
  const b = formatarMesAno(periodo.fim);
  if (a && b && a !== b) return `${a} a ${b}`;
  return a ?? b ?? "Realiza.vc";
}

function legendaContagem(payload: CartaoEdicao): string {
  const dpp = payload.encontrosDpp;
  const esp = payload.sessoesEspecialista;
  if (dpp > 0 && esp > 0) {
    return `${dpp} ${dpp === 1 ? "encontro" : "encontros"} e ${esp} ${esp === 1 ? "sessão" : "sessões"}`;
  }
  if (esp > 0) {
    return payload.realizados === 1 ? "sessão realizada" : "sessões realizadas";
  }
  return payload.realizados === 1
    ? "encontro realizado"
    : "encontros realizados";
}

/** O canvas selecionado é tanto a prova na tela quanto a fonte do PNG.
 *  Guarda S1: nunca recebe nem imprime quantidade de duplas/jornadas nem nome
 *  de jovem quando `payload.papel === "mentor"`. */
export function imprimirCartazAgregado(
  canvas: HTMLCanvasElement,
  payload: CartaoEdicao,
  destaques: DestaquesCartaoAgregado,
  escolha: PreferenciasCartazAgregado,
  escala = 2,
): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const id = escolha.modelo;
  const cores = tintaDoCartazAgregado(id, payload.papel, escolha.cores);
  const quadrado = escolha.formato === "1:1";
  const w = 540;
  const h = quadrado ? 540 : 960;
  const margem = 38;

  canvas.width = Math.round(w * escala);
  canvas.height = Math.round(h * escala);
  ctx.scale(canvas.width / w, canvas.height / h);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 16);
  ctx.clip();

  desenharFundoMatriz(ctx, h, MODELOS_AGREGADOS[id].matriz, cores);

  const fontes =
    typeof document !== "undefined"
      ? getComputedStyle(document.documentElement)
      : null;
  const sans = fontes?.fontFamily || "system-ui, sans-serif";
  const mono =
    fontes?.getPropertyValue("--font-jbmono").trim() ||
    "ui-monospace, monospace";
  const acento = cores.acento;
  const x = margem;
  const meio = w / 2;
  const largura = w - margem * 2;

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
      partes = quebrarLinhasCartaz(ctx, s, max);
      if (partes.length * tamanho * 1.05 <= h * 0.205) break;
    }
    ctx.textAlign = "center";
    partes.forEach((l, i) =>
      texto(
        l,
        meio,
        centroY + (i - (partes.length - 1) / 2) * tamanho * 1.08,
        ctx.font,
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

  // Cabeçalho do cartaz — S1: nome só existe e só aparece para jovem
  texto("Realiza.vc", x, quadrado ? 37 : 55, `600 20px ${sans}`);
  if (payload.papel === "jovem" && escolha.nome && payload.nome) {
    ctx.textAlign = "right";
    pequena(payload.nome, w - x, quadrado ? 36 : 54, 235);
    ctx.textAlign = "left";
  }

  const misto = payload.encontrosDpp > 0 && payload.sessoesEspecialista > 0;
  const subtituloFase =
    payload.rotuloFase ??
    (payload.fase === "completa" ? "Ciclo concluído" : "Jornada em andamento");

  if (id === "jornada") {
    const linha1 =
      payload.papel === "mentor" ? "Minha prática" : "Minha jornada";
    const linha2 = payload.papel === "mentor" ? "como mentor." : "no Realiza.";

    texto(linha1, x, h * 0.233, `600 ${quadrado ? 52 : 74}px ${sans}`);
    texto(linha2, x, h * 0.348, `400 ${quadrado ? 64 : 92}px ${sans}`, acento);

    if (misto) {
      const colunas: Array<[number, string]> = [
        [
          payload.encontrosDpp,
          payload.encontrosDpp === 1 ? "encontro" : "encontros",
        ],
        [
          payload.sessoesEspecialista,
          payload.sessoesEspecialista === 1 ? "sessão" : "sessões",
        ],
      ];
      for (const [i, [valor, unidade]] of colunas.entries()) {
        const coluna = x + i * 235;
        texto(
          String(valor),
          coluna,
          h * 0.525,
          `600 ${quadrado ? 66 : 94}px ${sans}`,
          cores.tinta,
          210,
        );
        pequena(unidade, coluna, h * 0.525 + (quadrado ? 22 : 32), 210);
      }
    } else {
      texto(
        String(payload.realizados),
        x,
        h * 0.53,
        `600 ${quadrado ? 76 : 112}px ${sans}`,
        cores.tinta,
        240,
      );
      pequena(
        legendaContagem(payload),
        x,
        h * 0.53 + (quadrado ? 24 : 34),
        largura,
      );
    }

    regra(h * 0.625);

    if (payload.papel === "jovem" && destaques.temasDestaque.length > 0) {
      pequena("TEMAS EM DESTAQUE", x, h * 0.695);
      texto(
        destaques.temasDestaque.slice(0, 2).join(" · "),
        x,
        h * 0.76,
        `500 ${quadrado ? 26 : 38}px ${sans}`,
        acento,
      );
    } else if (destaques.combinadosFeitos > 0) {
      pequena("DA CONVERSA PARA A PRÁTICA", x, h * 0.695);
      texto(
        destaques.combinadosFeitos === 1
          ? "1 combinado cumprido"
          : `${destaques.combinadosFeitos} combinados cumpridos`,
        x,
        h * 0.76,
        `500 ${quadrado ? 26 : 38}px ${sans}`,
        acento,
      );
    } else {
      pequena("MOMENTO DA EDIÇÃO", x, h * 0.695);
      texto(
        subtituloFase,
        x,
        h * 0.76,
        `500 ${quadrado ? 26 : 38}px ${sans}`,
        acento,
      );
    }

    if (destaques.metasTotal > 0 && destaques.metasAtingidas > 0) {
      pequena(
        `${destaques.metasAtingidas} DE ${destaques.metasTotal} METAS DO PLANO`,
        x,
        h * 0.855,
      );
    } else {
      pequena(subtituloFase.toUpperCase(), x, h * 0.855);
    }
  } else if (id === "travessia") {
    ctx.textAlign = "center";
    pequena(
      payload.papel === "mentor"
        ? "RETROSPECTIVA DE MENTORIA"
        : "MINHA RETROSPECTIVA",
      meio,
      h * 0.26,
    );
    texto(
      String(payload.realizados),
      meio,
      h * 0.545,
      `600 ${quadrado ? 148 : 210}px ${sans}`,
    );
    texto(
      payload.sessoesEspecialista > 0 && payload.encontrosDpp === 0
        ? payload.realizados === 1
          ? "sessão"
          : "sessões"
        : payload.realizados === 1
          ? "conversa"
          : "conversas",
      meio,
      h * 0.655,
      `400 ${quadrado ? 44 : 60}px ${sans}`,
      acento,
    );
    paragrafo(subtituloFase, h * 0.79, quadrado ? 20 : 28, 400, true);
    ctx.textAlign = "left";
  } else if (id === "combinados") {
    const n = destaques.combinadosFeitos;
    pequena("DA CONVERSA PARA A PRÁTICA", x, h * 0.235);
    texto(
      String(n),
      x,
      h * 0.61,
      `600 ${quadrado ? 162 : 226}px ${sans}`,
      cores.tinta,
      278,
    );
    ctx.strokeStyle = acento;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = quadrado ? 12 : 15;
    ctx.beginPath();
    ctx.moveTo(318, h * 0.52);
    ctx.quadraticCurveTo(337, h * 0.54, 352, h * 0.565);
    ctx.quadraticCurveTo(393, h * 0.48, 461, h * 0.383);
    ctx.stroke();
    texto(
      n === 1 ? "combinado" : "combinados",
      x,
      h * 0.737,
      `400 ${quadrado ? 53 : 71}px ${sans}`,
      acento,
    );
    texto(
      n === 1 ? "que saiu do papel." : "que saíram do papel.",
      x,
      h * 0.826,
      `500 ${quadrado ? 31 : 42}px ${sans}`,
    );
  } else if (id === "temas" && payload.papel === "jovem") {
    texto(
      "O que moveu.",
      x,
      h * 0.29,
      `400 ${quadrado ? 64 : 80}px ${sans}`,
      acento,
    );
    pequena("TEMAS DAS MINHAS CONVERSAS", x, h * 0.368);
    destaques.temasDestaque.slice(0, 3).forEach((tema, i) => {
      const y = h * (0.49 + i * 0.14);
      regra(y - (quadrado ? 26 : 42));
      texto(
        tema,
        x,
        y + 4,
        `500 ${quadrado ? 26 : 34}px ${sans}`,
        cores.tinta,
        largura,
      );
    });
  }

  regra(h * 0.918);
  pequena(formatarPeriodoCartaz(payload.periodo), x, h * 0.963, 295);
  ctx.textAlign = "right";
  pequena(
    payload.papel === "mentor" ? "Mentoria" : "Realiza.vc",
    w - x,
    h * 0.963,
    145,
  );
  ctx.textAlign = "left";
  ctx.restore();

  const moldura = prismaDoCartaz();
  if (!moldura.complete || !moldura.naturalWidth) return false;
  imprimirPrisma(ctx, moldura, w, h);
  return true;
}
