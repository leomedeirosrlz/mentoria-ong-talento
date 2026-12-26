// Horários em comum da dupla: cruza a grade semanal do mentor com a do
// jovem e projeta nas datas dos próximos dias. A leitura das grades passa
// pelo client da pessoa (a RLS decide), e o cálculo é puro.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  JANELA_PERIODO,
  PERIODOS,
  celulasDe,
  diaSemanaDe,
  gradeCombinada,
  periodosNoDia,
  toDateStr,
} from "@/lib/ciclo";
import type {
  CelulaDisponibilidade,
  DiaSemana,
  Disponibilidade,
  Periodo,
} from "@/lib/types";

export type GradesDaDupla = {
  mentorId: string;
  mentor: Disponibilidade | null;
  jovem: Disponibilidade | null;
  jovemNome: string | null;
};

/** As duas grades, no alcance de quem pede. `null` quando a dupla não é
 *  visível ou é de especialista: lá o horário nasce do combinado da sessão,
 *  não da grade semanal. */
export async function lerGradesDaDupla(
  supabase: SupabaseClient,
  duplaId: string
): Promise<GradesDaDupla | null> {
  const { data: dupla } = await supabase
    .from("duplas")
    .select("mentor_id, mentorado_id, trilha")
    .eq("id", duplaId)
    .maybeSingle();
  if (!dupla || dupla.trilha === "especialista") return null;
  const [{ data: mp }, { data: jovem }] = await Promise.all([
    supabase
      .from("mentor_profiles")
      .select("disponibilidade")
      .eq("profile_id", dupla.mentor_id)
      .maybeSingle(),
    supabase
      .from("mentorados")
      .select("disponibilidade, nome, nome_social")
      .eq("id", dupla.mentorado_id)
      .maybeSingle(),
  ]);
  return {
    mentorId: dupla.mentor_id as string,
    mentor: (mp?.disponibilidade ?? null) as Disponibilidade | null,
    jovem: (jovem?.disponibilidade ?? null) as Disponibilidade | null,
    jovemNome: (jovem?.nome_social ?? jovem?.nome ?? null) as string | null,
  };
}

/** Os quatro "não" são respostas diferentes: pedir a grade de quem falta é
 *  outra conversa que dizer que os horários não batem. */
export type SituacaoHorarios =
  | "em_comum"
  | "sem_intersecao"
  | "falta_jovem"
  | "falta_mentor"
  | "faltam_os_dois";

export type JanelaEmComum = {
  /** YYYY-MM-DD no fuso da operação */
  data: string;
  dia: DiaSemana;
  periodo: Periodo;
  /** o mentor já tem encontro nesse dia e período */
  ocupada: boolean;
};

/** Até onde a busca avança quando os primeiros dias estão todos ocupados. */
export const ALCANCE_HORARIOS = 28;

export type HorariosEmComum = {
  situacao: SituacaoHorarios;
  /** dias que a busca de fato cobriu: cresce até achar um horário livre */
  dias: number;
  semana: CelulaDisponibilidade[];
  janelas: JanelaEmComum[];
};

const fmtHora = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Período do dia em que um instante cai, na régua da própria grade. */
export function periodoDoInstante(iso: string): Periodo {
  const h = Number(fmtHora.format(new Date(iso)));
  return (
    PERIODOS.find((p) => {
      const [ini, fim] = JANELA_PERIODO[p];
      return h >= ini && h < fim;
    }) ?? (h < JANELA_PERIODO.manha[0] ? "manha" : "noite")
  );
}

export function cruzarHorarios(params: {
  mentor: Disponibilidade | null;
  jovem: Disponibilidade | null;
  agora: Date;
  dias: number;
  /** encontros já marcados do mentor na janela (qualquer dupla dele) */
  marcados: {
    data_hora: string | null;
    status: string;
    duracao_min?: number | null;
    sessao_id?: string | null;
  }[];
}): HorariosEmComum {
  const { mentor, jovem, agora, dias, marcados } = params;
  const temMentor = celulasDe(mentor).length > 0;
  const temJovem = celulasDe(jovem).length > 0;
  if (!temMentor || !temJovem) {
    return {
      situacao: temMentor
        ? "falta_jovem"
        : temJovem
          ? "falta_mentor"
          : "faltam_os_dois",
      dias,
      semana: [],
      janelas: [],
    };
  }
  const comum = gradeCombinada(mentor, jovem);
  if (!comum) {
    return { situacao: "sem_intersecao", dias, semana: [], janelas: [] };
  }

  const chave = (iso: string) =>
    `${toDateStr(new Date(iso))}:${periodoDoInstante(iso)}`;
  const ocupadas = new Set<string>();
  for (const e of marcados) {
    if (!e.data_hora) continue;
    const inicio = Date.parse(e.data_hora);
    const minutos = e.duracao_min ?? (e.sessao_id ? 120 : 60);
    const emAndamento =
      inicio <= agora.getTime() && agora.getTime() < inicio + minutos * 60_000;
    // quem já registrou o encontro em curso continua nele até o fim
    const marcado = e.status === "agendado" || e.status === "remarcado";
    if (!marcado && !(emAndamento && e.status === "realizado")) continue;
    ocupadas.add(chave(e.data_hora));
    if (emAndamento) ocupadas.add(chave(agora.toISOString()));
  }
  const hoje = toDateStr(agora);
  const horaAgora = Number(fmtHora.format(agora));
  const janelas: JanelaEmComum[] = [];
  let alcance = dias;
  for (let i = 0; i < alcance; i++) {
    const data = toDateStr(new Date(agora.getTime() + i * 86_400_000));
    const dia = diaSemanaDe(data);
    for (const periodo of periodosNoDia(comum, dia)) {
      // período de hoje que já acabou não é oferta
      if (data === hoje && horaAgora >= JANELA_PERIODO[periodo][1]) continue;
      janelas.push({
        data,
        dia,
        periodo,
        ocupada: ocupadas.has(`${data}:${periodo}`),
      });
    }
    // "está tudo ocupado" não ajuda ninguém a marcar: segue mais uma semana
    if (
      i === alcance - 1 &&
      alcance < ALCANCE_HORARIOS &&
      !janelas.some((j) => !j.ocupada)
    ) {
      alcance = Math.min(alcance + 7, ALCANCE_HORARIOS);
    }
  }
  return {
    situacao: "em_comum",
    dias: alcance,
    semana: comum.celulas,
    janelas,
  };
}
