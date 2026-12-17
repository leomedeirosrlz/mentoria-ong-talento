import type { MatrizVidro } from "@/lib/retrospectiva-shader/matrizes";
import type { CartaoEdicao } from "@/lib/retrospectiva-edicao-cenas";
import type { DestaquesCartaoAgregado } from "@/lib/retrospectiva-agregada-telas";
import { rotuloTemaAvaliacao } from "@/lib/ciclo";
import {
  desenharFundoMatriz,
  desenharMarcaRealiza,
  imprimirPrisma,
  larguraDaMarcaRealiza,
  marcaPrecisaDePlaca,
  ORDEM_PALETAS_CARTAZ,
  PALETAS_CARTAZ,
  prismaDoCartaz,
  quebrarLinhasCartaz,
  type PaletaCartaz,
} from "./cartaz-impresso";
import {
  aplicarGraoEditorial,
  desenharAviaoEditorial,
  desenharBaloesEditorial,
  desenharFolhaDobradaCombinados,
  desenharLaminasTravessia,
  desenharNumeroEditorial,
  tonsDaIlustracao,
} from "./ilustracao-cartaz-papel";

// Cartaz impresso da edição agregada (S1-safe):
// - Zero menção a "em dupla", "vocês", contagem de duplas/jornadas ou sinal de rematch.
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
  metas: {
    nomeJovem: "Do plano",
    nomeMentor: "Metas da prática",
    paletaJovem: "sol" as PaletaCartaz,
    paletaMentor: "petroleo" as PaletaCartaz,
    matriz: "constelacao" as MatrizVidro,
  },
  temas: {
    nomeJovem: "O que moveu",
    nomeMentor: "O que moveu",
    paletaJovem: "petroleo" as PaletaCartaz,
    paletaMentor: "petroleo" as PaletaCartaz,
    matriz: "afinidade" as MatrizVidro,
  },
  horas: {
    nomeJovem: "Horas de conversa",
    nomeMentor: "Horas de conversa",
    paletaJovem: "sol" as PaletaCartaz,
    paletaMentor: "petroleo" as PaletaCartaz,
    matriz: "arte_final" as MatrizVidro,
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

function nomePaleta(
  modelo: ModeloCartazAgregado,
  papel: CartaoEdicao["papel"],
  cores?: PreferenciasCartazAgregado["cores"],
): PaletaCartaz {
  return cores?.[modelo] ?? paletaPadrao(modelo, papel);
}

export function tintaDoCartazAgregado(
  modelo: ModeloCartazAgregado,
  papel: CartaoEdicao["papel"],
  cores?: PreferenciasCartazAgregado["cores"],
) {
  return PALETAS_CARTAZ[nomePaleta(modelo, papel, cores)];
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
  const ids: ModeloCartazAgregado[] = [];
  ids.push("jornada", "travessia");
  if (
    destaques.metasTotal > 0 &&
    destaques.metasAtingidas > destaques.combinadosFeitos
  ) {
    ids.push("metas");
  } else if (destaques.combinadosFeitos > 0) {
    ids.push("combinados");
  }
  if (payload.papel === "jovem" && destaques.temasDestaque.length > 0) {
    ids.push("temas");
  }
  if (destaques.horas) ids.push("horas");
  return ids.map((id) => ({
    id,
    nome:
      payload.papel === "mentor"
        ? MODELOS_AGREGADOS[id].nomeMentor
        : MODELOS_AGREGADOS[id].nomeJovem,
  }));
}

/** Só número e rótulo, igual para jovem e mentor: nada que identifique a dupla (S1). */
export function textosDasHoras(
  horas: NonNullable<DestaquesCartaoAgregado["horas"]>,
  papel: CartaoEdicao["papel"],
) {
  const h = Math.floor(horas.minutos / 60);
  const sobra = horas.minutos % 60;
  const minutos = (n: number) => `${n} ${n === 1 ? "minuto" : "minutos"}`;
  const escopo =
    horas.escopo === "mentoria"
      ? "na mentoria"
      : horas.escopo === "especialista"
        ? papel === "mentor"
          ? "como especialista"
          : "com especialistas"
        : "no programa";
  return {
    numero: h || horas.minutos,
    unidade: h
      ? `${h === 1 ? "hora" : "horas"}${sobra ? ` e ${minutos(sobra)}` : ""}`
      : horas.minutos === 1
        ? "minuto"
        : "minutos",
    escopo,
    minutoDoRelogio: sobra,
    horaDoRelogio: h % 12,
  };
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
  const faixa = a && b && a !== b ? `${a} a ${b}` : (a ?? b);
  if (!faixa) return "Realiza.vc";
  return periodo.parcial ? `Datas conhecidas · ${faixa}` : faixa;
}

export function tituloCartaz(payload: CartaoEdicao): string {
  if (payload.sessoesEspecialista && payload.encontrosDpp)
    return "Da mentoria à prática";
  if (payload.sessoesEspecialista) return "Sua trilha especialista";
  return payload.papel === "mentor"
    ? "Sua prática na mentoria"
    : "Sua história na mentoria";
}

function lerFontesCanvas(): { sans: string; mono: string } {
  if (typeof document === "undefined") {
    return {
      sans: '"Mitr", system-ui, sans-serif',
      mono: '"JetBrains Mono", ui-monospace, monospace',
    };
  }
  const raiz = getComputedStyle(document.documentElement);
  const sansVar =
    raiz.getPropertyValue("--font-sans").trim() ||
    raiz.fontFamily ||
    '"Mitr", system-ui, sans-serif';
  const monoVar =
    raiz.getPropertyValue("--font-jbmono").trim() ||
    '"JetBrains Mono", ui-monospace, monospace';
  return {
    sans: sansVar.includes("Mitr")
      ? sansVar
      : `${sansVar}, "Mitr", system-ui, sans-serif`,
    mono: monoVar.includes("JetBrains")
      ? monoVar
      : `${monoVar}, "JetBrains Mono", ui-monospace, monospace`,
  };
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

  const jovem = payload.papel === "jovem";
  const id = escolha.modelo;
  const paletaId = nomePaleta(id, payload.papel, escolha.cores);
  const cores = PALETAS_CARTAZ[paletaId];
  const tons = tonsDaIlustracao(cores.papel, paletaId);
  const quadrado = escolha.formato === "1:1";
  const w = 540;
  const h = quadrado ? 540 : 960;
  const margem = 40;

  canvas.width = Math.round(w * escala);
  canvas.height = Math.round(h * escala);
  ctx.scale(canvas.width / w, canvas.height / h);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 16);
  ctx.clip();

  // Base cromática com matriz suave + grão orgânico em toda a superfície (inclusive centro).
  const intensidadeLuz =
    id === "jornada" ? 0.22 : id === "travessia" ? 0.42 : 0.34;
  desenharFundoMatriz(
    ctx,
    h,
    MODELOS_AGREGADOS[id].matriz,
    cores,
    intensidadeLuz,
  );
  const { sans } = lerFontesCanvas();
  const escuro = paletaId === "mata" || paletaId === "petroleo";
  const sol = escuro
    ? tons.amarelo
    : paletaId === "sol"
      ? tons.creme
      : "#ffcb28";
  const contraste = escuro ? "#102928" : "#22453e";
  const meio = w / 2;
  const largura = w - margem * 2;
  const misto = payload.encontrosDpp > 0 && payload.sessoesEspecialista > 0;
  const especialista = payload.sessoesEspecialista > 0 && !misto;

  // Mede antes de imprimir para nunca comprimir os glifos na horizontal.
  function linha(
    frase: string,
    x: number,
    y: number,
    tam: number,
    max = largura,
    peso = 600,
    cor: string = cores.tinta,
    alinhamento: CanvasTextAlign = "center",
  ) {
    if (!ctx) return;
    ctx.font = `${peso} ${tam}px ${sans}`;
    const ajustado = Math.min(
      tam,
      (tam * max) / Math.max(1, ctx.measureText(frase).width),
    );
    ctx.font = `${peso} ${ajustado}px ${sans}`;
    ctx.textAlign = alinhamento;
    ctx.fillStyle = cor;
    ctx.fillText(frase, x, y);
  }
  function numero(n: number, x: number, y: number, tam: number, max = largura) {
    if (!ctx) return;
    desenharNumeroEditorial(ctx, String(n), x, y, tam, sans, cores.tinta, {
      alinhar: "center",
      trackingEm: 0.038,
      larguraMax: max,
    });
  }
  function brilho(x: number, y: number, r: number, cor: string) {
    if (!ctx) return;
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + 2, y - 2, x + r * 0.8, y);
    ctx.quadraticCurveTo(x + 2, y + 2, x, y + r);
    ctx.quadraticCurveTo(x - 2, y + 2, x - r * 0.8, y);
    ctx.quadraticCurveTo(x - 2, y - 2, x, y - r);
    ctx.fill();
  }
  // Roseta de papel recortado. O desenho continua atrás da ilustração.
  function selo(x: number, y: number, r: number, cor: string) {
    if (!ctx) return;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i * Math.PI) / 24;
      const raio = i % 2 ? r * 0.84 : r;
      const px = x + Math.cos(a) * raio,
        py = y + Math.sin(a) * raio;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.fillStyle = cor;
    ctx.fill();
  }
  const q = quadrado;
  function disco(x: number, y: number, r: number, cor: string) {
    if (!ctx) return;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i * Math.PI) / 32;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.fillStyle = cor;
    ctx.fill();
  }
  function estrela(
    x: number,
    y: number,
    r: number,
    cor: string,
    contorno?: string,
  ) {
    if (!ctx) return;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const raio = i % 2 === 0 ? r : r * 0.44;
      const px = x + Math.cos(a) * raio;
      const py = y + Math.sin(a) * raio;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(x, y - r);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, r * 0.11);
    if (contorno) {
      ctx.fillStyle = cor;
      ctx.fill();
      ctx.strokeStyle = contorno;
      ctx.stroke();
    } else {
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = cor;
      ctx.stroke();
    }
    ctx.restore();
  }
  if (id === "jornada") {
    const y = q ? 236 : 428;
    selo(254, y, q ? 107 : 193, escuro ? sol : contraste);
    brilho(q ? 122 : 55, y - 83, q ? 17 : 25, cores.tinta);
    brilho(q ? 403 : 477, y + 42, q ? 21 : 24, cores.tinta);
    brilho(q ? 424 : 442, y + 71, 10, cores.acento);
    desenharAviaoEditorial(ctx, tons, {
      cx: q ? 286 : 288,
      cy: y + 3,
      escala: q ? 1.07 : 1.85,
      anguloGraus: -7,
    });
    linha(
      jovem ? "Minha jornada" : "Minha prática",
      meio,
      q ? 72 : 133,
      q ? 48 : 63,
    );
    linha(
      especialista ? "na trilha especialista" : "na mentoria",
      meio,
      q ? 111 : 200,
      q ? 34 : 54,
      largura,
      400,
      cores.acento,
    );
    if (misto) {
      // Encontros de mentoria e sessões com especialista são unidades diferentes:
      // ficam lado a lado, cada uma com o seu rótulo, e nunca somadas.
      const yNum = q ? 398 : 748;
      const colunas: Array<[number, number, string, string]> = [
        [
          payload.encontrosDpp,
          142,
          payload.encontrosDpp === 1 ? "encontro" : "encontros",
          "de mentoria",
        ],
        [
          payload.sessoesEspecialista,
          398,
          payload.sessoesEspecialista === 1 ? "sessão" : "sessões",
          payload.papel === "mentor" ? "como especialista" : "com especialista",
        ],
      ];
      ctx.save();
      ctx.strokeStyle = cores.acento;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = q ? 1.5 : 2;
      ctx.beginPath();
      ctx.moveTo(meio, yNum - (q ? 58 : 96));
      ctx.lineTo(meio, yNum + (q ? 62 : 104));
      ctx.stroke();
      ctx.restore();
      for (const [valor, x, unidade, complemento] of colunas) {
        numero(valor, x, yNum, q ? 78 : 128, 206);
        linha(unidade, x, yNum + (q ? 28 : 42), q ? 24 : 32, 206, 600);
        linha(
          complemento,
          x,
          yNum + (q ? 51 : 76),
          q ? 19 : 25,
          206,
          400,
          cores.acento,
        );
      }
    } else {
      numero(payload.realizados, meio, q ? 415 : 755, q ? 90 : 150);
      linha(
        especialista
          ? payload.realizados === 1
            ? "sessão"
            : "sessões"
          : payload.realizados === 1
            ? "encontro"
            : "encontros",
        meio,
        q ? 447 : 807,
        q ? 30 : 45,
        largura,
        500,
      );
    }
  } else if (id === "travessia") {
    desenharLaminasTravessia(ctx, tons, w, h, q);
    const y = q ? 244 : 435;
    // Uma onda para cada lado do número, como duas vozes.
    for (const lado of [-1, 1]) {
      ctx.strokeStyle = cores.acento;
      ctx.lineCap = "round";
      [12, 24, 47, 27, 16].forEach((comprimento, i) => {
        const x = meio + lado * (183 + i * 17);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(x, y - comprimento);
        ctx.lineTo(x, y + comprimento);
        ctx.stroke();
      });
    }
    linha(jovem ? "Abri espaço" : "Fiz tempo", meio, q ? 78 : 141, q ? 47 : 69);
    linha(
      jovem ? "pra aprender." : "pra escutar.",
      meio,
      q ? 132 : 217,
      q ? 46 : 66,
      largura,
      400,
      cores.acento,
    );
    numero(payload.realizados, meio, y + (q ? 63 : 96), q ? 169 : 248, 334);
    linha(
      especialista
        ? payload.realizados === 1
          ? "sessão"
          : "sessões"
        : payload.realizados === 1
          ? "conversa"
          : "conversas",
      meio,
      q ? 375 : 638,
      q ? 55 : 78,
      largura,
      600,
    );
    linha(
      especialista
        ? "na trilha especialista"
        : misto
          ? "na mentoria e na trilha especialista"
          : "na mentoria",
      meio,
      q ? 423 : 713,
      q ? 31 : 46,
      largura,
      400,
      cores.acento,
    );
  } else if (id === "combinados") {
    const y = q ? 247 : 422;
    selo(373, y, q ? 98 : 142, sol);
    desenharFolhaDobradaCombinados(ctx, tons, {
      x: q ? 308 : 272,
      y: y - (q ? 79 : 113),
      largura: q ? 134 : 191,
      altura: q ? 160 : 228,
      escala: q ? 0.75 : 1,
    });
    brilho(q ? 253 : 215, y - (q ? 48 : 88), 21, cores.acento);
    const n = destaques.combinadosFeitos;
    linha("Da conversa", meio, q ? 71 : 155, q ? 43 : 64);
    linha(
      "à prática.",
      meio,
      q ? 118 : 230,
      q ? 44 : 71,
      largura,
      400,
      cores.acento,
    );
    numero(n, 134, y + (q ? 55 : 86), q ? 145 : 211, 173);
    linha(
      n === 1 ? "combinado" : "combinados",
      meio,
      q ? 396 : 687,
      q ? 56 : 78,
      largura,
    );
    linha(
      n === 1 ? "que saiu do papel." : "que saíram do papel.",
      meio,
      q ? 441 : 759,
      q ? 33 : 44,
      largura,
      400,
      cores.acento,
    );
  } else if (id === "metas") {
    const total = Math.max(0, destaques.metasTotal);
    const atingidas = Math.max(0, Math.min(total, destaques.metasAtingidas));
    const ySelo = q ? 105 : 185;
    const rSelo = q ? 67 : 105;
    selo(405, ySelo, rSelo, escuro ? sol : contraste);
    estrela(405, ySelo, rSelo * 0.55, escuro ? contraste : sol);
    brilho(q ? 116 : 62, ySelo - (q ? 12 : 18), q ? 13 : 19, cores.acento);
    brilho(q ? 452 : 482, ySelo + (q ? 34 : 52), q ? 15 : 22, cores.tinta);
    linha(
      jovem ? "Metas do" : "Metas da",
      margem,
      q ? 78 : 158,
      q ? 42 : 58,
      290,
      600,
      cores.tinta,
      "left",
    );
    linha(
      jovem ? "plano" : "prática",
      margem,
      q ? 128 : 235,
      q ? 58 : 82,
      290,
      600,
      cores.acento,
      "left",
    );
    linha(
      `${atingidas} de ${total}`,
      meio,
      q ? 310 : 520,
      q ? 106 : 158,
      largura,
      600,
      cores.tinta,
    );
    const yEstrelas = q ? 352 : 630;
    if (total > 0 && total <= 10) {
      const r = q ? 17 : 27;
      const passo = q ? 39 : 58;
      const inicioX = meio - ((total - 1) * passo) / 2;
      for (let i = 0; i < total; i++) {
        estrela(
          inicioX + i * passo,
          yEstrelas,
          r,
          tons.amarelo,
          i < atingidas ? cores.acento : undefined,
        );
      }
    } else if (total > 10) {
      estrela(meio, yEstrelas, q ? 24 : 34, tons.amarelo, cores.acento);
    }
    linha(
      total === 1
        ? "meta do plano alcançada"
        : "metas do plano alcançadas",
      meio,
      q ? 425 : 770,
      q ? 38 : 55,
      largura,
      500,
      cores.tinta,
    );
  } else if (id === "horas" && destaques.horas) {
    const t = textosDasHoras(destaques.horas, payload.papel);
    const y = q ? 236 : 428;
    const rSelo = q ? 107 : 193;
    const rFace = rSelo * 0.76;
    selo(meio, y, rSelo, escuro ? sol : contraste);
    brilho(q ? 122 : 62, y - rSelo * 0.43, q ? 17 : 25, cores.tinta);
    brilho(q ? 420 : 472, y + rSelo * 0.35, q ? 19 : 24, cores.acento);
    disco(meio, y, rFace, cores.papel);
    ctx.save();
    ctx.strokeStyle = cores.tinta;
    ctx.lineCap = "round";
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const de = rFace * (i % 3 ? 0.84 : 0.76);
      ctx.lineWidth = i % 3 ? rFace * 0.03 : rFace * 0.055;
      ctx.beginPath();
      ctx.moveTo(meio + Math.sin(a) * de, y - Math.cos(a) * de);
      ctx.lineTo(meio + Math.sin(a) * rFace * 0.92, y - Math.cos(a) * rFace * 0.92);
      ctx.stroke();
    }
    // Os ponteiros marcam as horas e os minutos da soma, não a hora do dia.
    const aMin = (t.minutoDoRelogio / 60) * Math.PI * 2;
    const aHora = ((t.horaDoRelogio + t.minutoDoRelogio / 60) / 12) * Math.PI * 2;
    for (const [angulo, comp, larg, cor] of [
      [aHora, rFace * 0.5, rFace * 0.085, cores.tinta],
      [aMin, rFace * 0.72, rFace * 0.055, cores.acento],
    ] as const) {
      ctx.strokeStyle = cor;
      ctx.lineWidth = larg;
      ctx.beginPath();
      ctx.moveTo(meio, y);
      ctx.lineTo(meio + Math.sin(angulo) * comp, y - Math.cos(angulo) * comp);
      ctx.stroke();
    }
    ctx.restore();
    disco(meio, y, rFace * 0.07, cores.tinta);
    linha("Horas de conversa", meio, q ? 72 : 133, q ? 44 : 58);
    linha(t.escopo, meio, q ? 111 : 200, q ? 34 : 54, largura, 400, cores.acento);
    numero(t.numero, meio, q ? 415 : 755, q ? 90 : 150);
    linha(t.unidade, meio, q ? 447 : 807, q ? 30 : 45, largura, 500);
  } else if (id === "temas" && jovem) {
    const y = q ? 107 : 188;
    selo(403, y, q ? 77 : 106, contraste);
    desenharBaloesEditorial(ctx, tons, {
      cx: 400,
      cy: y,
      escala: q ? 0.76 : 0.89,
    });
    linha(
      "O que me",
      margem,
      y - 6,
      q ? 46 : 54,
      229,
      500,
      cores.tinta,
      "left",
    );
    linha(
      "moveu",
      margem,
      y + (q ? 51 : 73),
      q ? 64 : 77,
      234,
      600,
      cores.acento,
      "left",
    );
    const temas = destaques.temasDestaque
      .slice(0, 3)
      .map(rotuloTemaAvaliacao);
    temas.forEach((tema, i) => {
      const y = (q ? 325 : 562) + (i - (temas.length - 1) / 2) * (q ? 85 : 151);
      selo(74, y, q ? 25 : 32, i === 1 ? tons.lima : tons.amarelo);
      linha(String(i + 1), 74, y + 9, 25, 38, 600, tons.escuro);
      let tamanho = q ? 34 : 46;
      let linhas: string[];
      do {
        ctx.font = `500 ${tamanho}px ${sans}`;
        linhas = quebrarLinhasCartaz(ctx, tema, 376);
        if (linhas.length <= 2) break;
        tamanho -= 2;
      } while (tamanho > 14);
      linhas
        .slice(0, 2)
        .forEach((parte, j) =>
          linha(
            parte,
            117,
            y + tamanho * (0.34 + j * 1.12 - (linhas.length > 1 ? 0.56 : 0)),
            tamanho,
            376,
            500,
            cores.tinta,
            "left",
          ),
        );
    });
  }
  // Assinatura única. Nunca imprime nomes ou temas de jovens no recorte mentor.
  const nome = jovem && escolha.nome && payload.nome;
  const anoA = formatarMesAno(payload.periodo.inicio)?.slice(-4);
  const anoB = formatarMesAno(payload.periodo.fim)?.slice(-4);
  const ano = anoA === anoB && anoA && !payload.periodo.parcial ? anoA : "";
  const assinatura = [nome, ano].filter(Boolean).join("  /  ");
  const base = h - (q ? 39 : 60);
  const tamMarca = 24;
  const larguraMarca = larguraDaMarcaRealiza(ctx, tamMarca);
  desenharMarcaRealiza(ctx, {
    x: assinatura ? margem : meio,
    y: base,
    tamanho: tamMarca,
    alinhamento: assinatura ? "left" : "center",
    corTexto: cores.tinta,
    placa: marcaPrecisaDePlaca(paletaId),
  });
  if (assinatura)
    linha(
      assinatura,
      w - margem,
      base,
      23,
      Math.min(273, largura - larguraMarca - 40),
      400,
      cores.tinta,
      "right",
    );
  aplicarGraoEditorial(ctx, w, h, 0.12);
  ctx.restore();

  const moldura = prismaDoCartaz();
  if (!moldura.complete || !moldura.naturalWidth) return false;
  imprimirPrisma(ctx, moldura, w, h);
  return true;
}
