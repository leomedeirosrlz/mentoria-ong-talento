import type { EventoHabitoCampanha, JanelaCampanha } from "@/lib/campanha";

export const JANELA: JanelaCampanha = { inicio: "2026-12-01", fim: "2026-12-20" };

export const dth = (dia: string, hhmm = "12:00") => new Date(`${dia}T${hhmm}:00-03:00`);

export function habito(
  encontroId: string,
  duplaId: string,
  dia: string,
  over: Partial<EventoHabitoCampanha> = {}
): EventoHabitoCampanha {
  const realizadoEm = dth(dia, "19:00");
  return {
    encontroId,
    duplaId,
    encontroRealizado: true,
    registroProprioElegivel: true,
    deRegularizacao: false,
    realizadoEm,
    agendadoEm: new Date(realizadoEm.getTime() - 48 * 3_600_000),
    registradoEm: new Date(realizadoEm.getTime() + 2 * 3_600_000),
    ...over,
  };
}
