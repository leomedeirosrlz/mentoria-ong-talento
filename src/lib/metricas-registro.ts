// Domínio puro das métricas de preenchimento do registro (REALIZA-217,
// fase 1): agrega as linhas de registro_tentativas dos últimos 30 dias no
// resumo que a coordenação lê em /registros. Puro — roda no server render
// e no vitest; o volume (form semanal, dezenas/mês) não justifica uma RPC
// de agregação, então a conta mora aqui sobre as linhas brutas.

import { poucasPessoas } from "@/lib/adocao";

// o embed vem objeto ou array conforme a leitura
type EncontroDaTentativa = { registro?: unknown };

/** O mínimo que a agregação lê de cada tentativa — o select da query
 *  satisfaz estruturalmente (manter enxuto deixa a função testável). */
export type TentativaMetrica = {
  origem: string;
  dispositivo: string | null;
  duracao_ms: number | null;
  concluido: boolean;
  // o que segue alimenta "onde param"; ausente = a leitura não pediu
  profile_id?: string | null;
  dupla_id?: string;
  encontro_id?: string | null;
  etapas?: unknown;
  encontro?: EncontroDaTentativa | EncontroDaTentativa[] | null;
  inicio?: string | null;
  ultima_atividade?: string | null;
};

export type MetricasRegistro = {
  /** tentativas no recorte (30 dias). */
  total: number;
  /** sessões que terminaram em registro salvo. */
  concluidas: number;
  /** % concluídas (0–100, inteiro). null sem tentativas. */
  pctConcluidas: number | null;
  /** mediana de duracao_ms das concluídas. null sem concluída. */
  medianaMs: number | null;
  /** contagem por dispositivo informado. */
  mobile: number;
  desktop: number;
  tablet: number;
  /** % mobile sobre as que informaram dispositivo. null sem nenhuma. */
  pctMobile: number | null;
  /** % de tentativas abertas em dialog (retroativo) — o fluxo de
   *  catch-up. null sem tentativas. */
  pctRetroativo: number | null;
  /** passo (1 a 3) em que mais gente parou sem registrar; null quando são
   *  poucas pessoas para dizer sem apontar ninguém */
  passoOndeParam: number | null;
};

/** O passo mais adiante em que a sessão passou tempo. */
function passoMaisLonge(etapas: unknown): number {
  const passos =
    etapas && typeof etapas === "object"
      ? Object.keys(etapas).map(Number).filter((n) => n >= 1 && n <= 3)
      : [];
  return passos.length ? Math.max(...passos) : 1;
}

/** Abandono de verdade: o mesmo encontro não ganhou registro depois, nem em
 *  outra sessão. Conta pessoas, não sessões. */
function passoOndeParam(
  rows: TentativaMetrica[],
  agora: Date
): number | null {
  // quem mexeu há pouco ainda pode estar preenchendo
  const recente = (r: TentativaMetrica) => {
    const ultima = r.ultima_atividade ?? r.inicio;
    return !!ultima && agora.getTime() - Date.parse(ultima) < 86400_000;
  };
  const chave = (r: TentativaMetrica) =>
    r.encontro_id ?? `${r.dupla_id}:${r.profile_id}`;
  const salvos = new Set(rows.filter((r) => r.concluido).map(chave));
  const temRegistro = (r: TentativaMetrica) => {
    const encontro = Array.isArray(r.encontro) ? r.encontro[0] : r.encontro;
    const reg = encontro?.registro;
    return Array.isArray(reg) ? reg.length > 0 : !!reg;
  };
  // quantas sessões a pessoa largou não importa: vale onde ela chegou
  const passoDe = new Map<string, number>();
  for (const r of rows) {
    if (r.concluido || r.origem === "edicao" || !r.profile_id) continue;
    if (salvos.has(chave(r)) || temRegistro(r) || recente(r)) continue;
    passoDe.set(
      r.profile_id,
      Math.max(passoDe.get(r.profile_id) ?? 1, passoMaisLonge(r.etapas))
    );
  }
  const porPasso = new Map<number, number>();
  for (const p of passoDe.values()) porPasso.set(p, (porPasso.get(p) ?? 0) + 1);
  const ordem = [...porPasso].sort((a, b) => b[1] - a[1]);
  const [primeiro, segundo] = ordem;
  // empate não aponta passo nenhum
  if (!primeiro || primeiro[1] === segundo?.[1]) return null;
  return poucasPessoas(primeiro[1]) ? null : primeiro[0];
}

/** Mediana de um conjunto — para par devolve a média dos dois centrais. */
export function mediana(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const ord = [...nums].sort((a, b) => a - b);
  const meio = ord.length >> 1;
  return ord.length % 2 === 1
    ? ord[meio]!
    : (ord[meio - 1]! + ord[meio]!) / 2;
}

const pct = (parte: number, total: number): number | null =>
  total === 0 ? null : Math.round((parte / total) * 100);

export function agregarTentativas(
  rows: TentativaMetrica[],
  agora = new Date()
): MetricasRegistro {
  const concluidas = rows.filter((r) => r.concluido);
  const duracoes = concluidas
    .map((r) => r.duracao_ms)
    .filter((d): d is number => typeof d === "number" && d >= 0);
  const mobile = rows.filter((r) => r.dispositivo === "mobile").length;
  const desktop = rows.filter((r) => r.dispositivo === "desktop").length;
  const tablet = rows.filter((r) => r.dispositivo === "tablet").length;
  const comDispositivo = mobile + desktop + tablet;
  return {
    total: rows.length,
    concluidas: concluidas.length,
    pctConcluidas: pct(concluidas.length, rows.length),
    medianaMs: mediana(duracoes),
    mobile,
    desktop,
    tablet,
    pctMobile: pct(mobile, comDispositivo),
    pctRetroativo: pct(
      rows.filter((r) => r.origem === "retroativo").length,
      rows.length
    ),
    passoOndeParam: passoOndeParam(rows, agora),
  };
}

/** Duração em texto corrido pt-BR — "45 s" abaixo do minuto, "2min30s" com
 *  segundos quebrados, "12 min" redondo a partir de 10. */
export function fmtDuracaoMs(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 10) {
    const resto = s % 60;
    return resto === 0 ? `${min} min` : `${min}min${String(resto).padStart(2, "0")}s`;
  }
  return `${min} min`;
}
