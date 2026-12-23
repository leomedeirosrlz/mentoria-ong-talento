// Datas e cronograma das folhas de mês da cena "tempo juntos". Lógica pura,
// sem DOM, para rodar em SSR, Node e Vitest.
import { ESPERA_CONTAGEM_MS } from "./contagem-curva";

export interface DataCalendario {
  readonly iso: string;
  readonly dia: string;
  readonly mesCurto: string;
  readonly ano: string;
  readonly rotuloTopo: string;
  readonly chave: string;
}

const FORMATADOR_MES = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  timeZone: "UTC",
});

export function parsearDataCalendario(isoBruto: string): DataCalendario | null {
  const limpo = isoBruto.trim();
  const trecho = limpo.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trecho)) return null;
  const data = new Date(`${trecho}T12:00:00Z`);
  if (!Number.isFinite(data.getTime())) return null;

  const [ano, , dia] = trecho.split("-");
  const mesCurto = FORMATADOR_MES.format(data)
    .replace(/\./g, "")
    .trim()
    .toUpperCase();

  return {
    iso: limpo,
    dia,
    mesCurto,
    ano,
    rotuloTopo: `${mesCurto} · ${ano}`,
    chave: `${ano}-${mesCurto}-${dia}`,
  };
}

export function normalizarDatasCalendario(
  datas: readonly string[],
): DataCalendario[] {
  const saida: DataCalendario[] = [];
  for (const d of datas) {
    const item = parsearDataCalendario(d);
    if (item) saida.push(item);
  }
  return saida;
}

/**
 * Um dia por mês, do mês de `inicio` ao de `fim`, sem pular nenhum no caminho
 * (inclusive os meses sem encontro). Entradas inválidas ou invertidas dão [].
 */
export function mesesEntre(inicio: string, fim: string): string[] {
  const a = /^(\d{4})-(\d{2})/.exec(inicio.trim());
  const b = /^(\d{4})-(\d{2})/.exec(fim.trim());
  if (!a || !b) return [];
  const de = Number(a[1]) * 12 + Number(a[2]) - 1;
  const ate = Number(b[1]) * 12 + Number(b[2]) - 1;
  if (ate < de || ate - de > 240) return [];
  return Array.from({ length: ate - de + 1 }, (_, i) => {
    const n = de + i;
    return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}-01`;
  });
}

/** Folhas de mês: o ano no topo e o mês abreviado no lugar do dia. */
export function normalizarMesesCalendario(
  datas: readonly string[],
): DataCalendario[] {
  return normalizarDatasCalendario(datas).map((d) => ({
    ...d,
    dia: d.mesCurto,
    rotuloTopo: d.ano,
    chave: `${d.ano}-${d.mesCurto}`,
  }));
}

/** Quantas folhas ficam em voo ao mesmo tempo: cada uma voa por 2,2 passos. */
export const VOO_DA_FOLHA = 2.2;
const FOLHAS_VISIVEIS_NA_PILHA = 3;

/**
 * Tempo da animação das folhas de `n` meses. A régua (`alvo`) é a mesma do
 * número do título: `passoDaContagem(ms, alvo, duracaoMs).posicao`. Poucos
 * meses voam devagar; muitos, em revoada, sem passar de 3,2 s.
 */
export function cronogramaFolhas(n: number, desktop = false) {
  const folhas = Math.max(1, Math.floor(n));
  const duracaoMs = desktop
    ? Math.min(4400, 1900 + 420 * (folhas - 1))
    : Math.min(3200, 1100 + 250 * (folhas - 1));
  return {
    duracaoMs,
    alvo: folhas > 1 ? folhas - 2 + VOO_DA_FOLHA : 0,
    pousoMs: ESPERA_CONTAGEM_MS + duracaoMs,
  };
}

export interface EstadoDaFolha {
  readonly visivel: boolean;
  readonly x: number;
  readonly y: number;
  readonly giro: number;
  readonly escala: number;
  readonly opacidade: number;
}

const suave = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const sorte = (i: number) => Math.sin(i * 12.9898 + 4.1) * 0.5;

/**
 * Posição da folha `i` (0 = primeiro mês, no topo) quando a régua marca
 * `posicao`. A folha solta em `posicao = i`, voa por `VOO_DA_FOLHA` passos
 * (sobe, gira e se afasta, sempre para o lado oposto da anterior) e some. As
 * de baixo sobem na pilha à medida que as de cima saem. A última nunca sai.
 */
export function estadoDaFolha(
  i: number,
  folhas: number,
  posicao: number,
): EstadoDaFolha {
  const ultima = i >= folhas - 1;
  const q = ultima ? 0 : Math.max(0, Math.min(1, (posicao - i) / VOO_DA_FOLHA + 1e-9));
  const rank = Math.max(0, Math.min(FOLHAS_VISIVEIS_NA_PILHA, i - posicao));
  const lado = i % 2 ? 1 : -1;
  const j = sorte(i);
  const sobe = 1 - (1 - q) ** 3;
  const x = lado * (92 + 30 * j) * q ** 1.7 + 0;
  const y = -46 * sobe + 118 * q ** 3 + rank * 7;
  const giro = lado * (10 + 8 * j) * sobe * 1.5 + (rank ? sorte(i + 7) * 2 : 0);
  return {
    visivel: q < 1 && (i - posicao < FOLHAS_VISIVEIS_NA_PILHA + 0.001),
    x,
    y,
    giro,
    escala: 1 + 0.07 * Math.sin(q * Math.PI) - rank * 0.018,
    opacidade: 1 - suave(0.55, 1, q),
  };
}

/**
 * Tempo da cena "tempo juntos", contado a partir da resposta: a espera, as
 * folhas voando e a frase 1,8 s no pouso, nunca menos de 4,8 s. A cena e a
 * barra de progresso leem daqui para fecharem juntas.
 */
export function duracaoTempoJuntosMs(inicio: string, fim: string, desktop = false) {
  const folhas = Math.max(1, mesesEntre(inicio, fim).length);
  const { pousoMs } = cronogramaFolhas(folhas, desktop);
  return desktop
    ? Math.max(7000, pousoMs + 3600)
    : Math.max(4800, pousoMs + 1800);
}
