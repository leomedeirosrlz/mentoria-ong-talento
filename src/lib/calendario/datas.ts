/** Contas de dia de calendário ("YYYY-MM-DD") do calendário da Agenda. Nada
 *  aqui depende do fuso da máquina: o dia é ancorado em UTC e só os instantes
 *  (hora do encontro) passam por São Paulo. */

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
export const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const SEMANA_LONGA = [
  "domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado",
];

const fmtHora = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const paraISO = (d: Date) => d.toISOString().slice(0, 10);
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const diaDaSemana = (iso: string) => utc(iso).getUTCDay();
export const numeroDoDia = (iso: string) => Number(iso.slice(8, 10));

export function somarDias(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return paraISO(d);
}

/** ano * 12 + mês (0 = janeiro) — compara e navega meses sem virar ano na mão. */
export function mesIndice(iso: string): number {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
}

export function primeiroDoMes(idx: number): string {
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}-01`;
}

export const ultimoDoMes = (idx: number) => somarDias(primeiroDoMes(idx + 1), -1);

/** Semanas de domingo a sábado que têm algum dia do mês (de quatro a seis). */
export function semanasDoMes(idx: number): string[][] {
  const primeiro = primeiroDoMes(idx);
  const inicio = somarDias(primeiro, -diaDaSemana(primeiro));
  return Array.from({ length: 6 }, (_, s) =>
    Array.from({ length: 7 }, (_, d) => somarDias(inicio, s * 7 + d))
  ).filter((s) => s.some((d) => mesIndice(d) === idx));
}

export function semanaDe(iso: string): string[] {
  const inicio = somarDias(iso, -diaDaSemana(iso));
  return Array.from({ length: 7 }, (_, d) => somarDias(inicio, d));
}

/** "Dezembro"; o ano só aparece quando não é o de hoje. */
export function tituloMes(idx: number, hoje: string): string {
  const ano = Math.floor(idx / 12);
  const nome = maiuscula(MESES[idx % 12]);
  return ano === Number(hoje.slice(0, 4)) ? nome : `${nome} ${ano}`;
}

/** "Sábado, 26 de dezembro" */
export function dataExtenso(iso: string): string {
  return `${maiuscula(SEMANA_LONGA[diaDaSemana(iso)])}, ${numeroDoDia(iso)} de ${MESES[utc(iso).getUTCMonth()]}`;
}

/** "seg 28 dez" */
export function dataCurta(iso: string): string {
  return `${SEMANA_CURTA[diaDaSemana(iso)]} ${numeroDoDia(iso)} ${MESES[utc(iso).getUTCMonth()].slice(0, 3)}`;
}

export const horaDe = (instante: number | Date) => fmtHora.format(instante);

/** "19h", "19h30": cabe junto do nome na célula do mês. */
export const horaCurta = (instante: number) => horaDe(instante).replace(":00", "h").replace(":", "h");

export function minutosDe(instante: number): number {
  const [h, m] = horaDe(instante).split(":").map(Number);
  return h * 60 + m;
}
