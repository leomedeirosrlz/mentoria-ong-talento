export const FUSO_CAMPANHA = "America/Sao_Paulo";
export const DIA_MS = 86_400_000;
export const HORA_MS = 3_600_000;

const fmtDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO_CAMPANHA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const fmtDataCurta = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_CAMPANHA,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Data civil YYYY-MM-DD no fuso da campanha. */
export function dataSp(d: Date): string {
  return fmtDia.format(d);
}

/** Bounds da semana calendário seg–dom em SP, espelhando `semanaBounds` do
 *  ciclo sem importar o módulo operacional inteiro. */
export function semanaBoundsCampanha(hoje: Date): { seg: string; dom: string } {
  const hojeData = new Date(`${dataSp(hoje)}T12:00:00Z`);
  const dow = (hojeData.getUTCDay() + 6) % 7;
  const seg = new Date(hojeData.getTime() - dow * DIA_MS);
  const dom = new Date(seg.getTime() + 6 * DIA_MS);
  return {
    seg: seg.toISOString().slice(0, 10),
    dom: dom.toISOString().slice(0, 10),
  };
}

export function dataDentroDaJanela(d: Date, janela: { inicio: string; fim: string }): boolean {
  const data = dataSp(d);
  return data >= janela.inicio && data <= janela.fim;
}

export function janelaAbertaEm(agora: Date, janela: { inicio: string; fim: string }): boolean {
  return dataDentroDaJanela(agora, janela);
}

export function adicionarHoras(d: Date, horas: number): Date {
  return new Date(d.getTime() + horas * HORA_MS);
}

export function formatarDataCurta(d: Date): string {
  return fmtDataCurta.format(d);
}
