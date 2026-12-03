import type {
  BaseAdultaCampanha,
  CreditoCampanha,
  EstoqueS0Campanha,
  EventoHabitoCampanha,
  FatosJovemCampanha,
  FatosPapelCampanha,
  JanelaCampanha,
  TrilhaAdultaCampanha,
} from "./types";
import { dataDentroDaJanela, dataSp, semanaBoundsCampanha } from "./tempo";

const HORA_MS = 3_600_000;

function inteiroEntre(valor: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(valor)));
}

/** Marcos normalizados do estoque: o total é sempre 60, independentemente
 *  do tamanho de S0. A conta usa comparação inteira para não depender de
 *  ponto flutuante em frações como 1/3. */
export function creditosRegularizacao(estoque: EstoqueS0Campanha): CreditoCampanha[] {
  const s0 = Math.max(0, Math.floor(estoque.s0));
  if (s0 === 0) {
    return [{ chave: "regularizacao:d0", pontos: 60, origem: "derivado" }];
  }
  const resolvidos = inteiroEntre(estoque.maiorResolvidos, 0, s0);
  const creditos: CreditoCampanha[] = [];
  if (resolvidos >= 1) {
    creditos.push({ chave: "regularizacao:primeiro", pontos: 5, origem: "derivado" });
  }
  for (const marco of [25, 50, 75, 100]) {
    if (100 * resolvidos >= marco * s0) {
      creditos.push({
        chave: `regularizacao:${marco}`,
        pontos: 10,
        origem: "derivado",
      });
    }
  }
  if (resolvidos >= s0) {
    creditos.push({ chave: "regularizacao:zero", pontos: 15, origem: "derivado" });
  }
  return creditos;
}

export type MotivoHabitoNaoElegivel =
  | "encontro_nao_realizado"
  | "sem_registro_proprio"
  | "regularizacao"
  | "fora_da_janela"
  | "agendamento_tardio"
  | "registro_antes_do_encontro"
  | "registro_tardio";

export type DecisaoHabitoCampanha = {
  encontroId: string;
  duplaId: string;
  elegivel: boolean;
  creditado: boolean;
  motivo: MotivoHabitoNaoElegivel | "cap_dupla_dia" | "cap_semana" | "cap_campanha" | null;
};

function motivoInelegibilidade(
  evento: EventoHabitoCampanha,
  janela: JanelaCampanha
): MotivoHabitoNaoElegivel | null {
  if (!evento.encontroRealizado) return "encontro_nao_realizado";
  if (!evento.registroProprioElegivel) return "sem_registro_proprio";
  if (evento.deRegularizacao) return "regularizacao";
  if (!dataDentroDaJanela(evento.realizadoEm, janela)) return "fora_da_janela";
  if (evento.agendadoEm.getTime() > evento.realizadoEm.getTime() - 24 * HORA_MS) {
    return "agendamento_tardio";
  }
  if (evento.registradoEm.getTime() < evento.realizadoEm.getTime()) {
    return "registro_antes_do_encontro";
  }
  if (evento.registradoEm.getTime() > evento.realizadoEm.getTime() + 24 * HORA_MS) {
    return "registro_tardio";
  }
  return null;
}

/** Deriva o hábito repetível com caps determinísticos 1/dupla/dia,
 *  2/pessoa/semana e 4/campanha. O adaptador deve passar somente eventos de
 *  uma única pessoa e preservar os timestamps originais: o recálculo usa a
 *  ordem de realização para escolher as chaves elegíveis. Misturar pessoas na
 *  mesma lista torna o cap semanal incorreto. */
export function derivarCreditosHabito(
  eventosDaPessoa: EventoHabitoCampanha[],
  janela: JanelaCampanha
): { creditos: CreditoCampanha[]; decisoes: DecisaoHabitoCampanha[] } {
  const ordenados = [...eventosDaPessoa].sort((a, b) => {
    const porRealizacao = a.realizadoEm.getTime() - b.realizadoEm.getTime();
    if (porRealizacao !== 0) return porRealizacao;
    const porRegistro = a.registradoEm.getTime() - b.registradoEm.getTime();
    if (porRegistro !== 0) return porRegistro;
    return a.encontroId.localeCompare(b.encontroId);
  });
  const diasPorDupla = new Set<string>();
  const porSemana = new Map<string, number>();
  const creditos: CreditoCampanha[] = [];
  const decisoes: DecisaoHabitoCampanha[] = [];

  for (const evento of ordenados) {
    const inelegivel = motivoInelegibilidade(evento, janela);
    if (inelegivel) {
      decisoes.push({
        encontroId: evento.encontroId,
        duplaId: evento.duplaId,
        elegivel: false,
        creditado: false,
        motivo: inelegivel,
      });
      continue;
    }
    const dia = dataSp(evento.realizadoEm);
    const chaveDia = `${evento.duplaId}:${dia}`;
    const { seg } = semanaBoundsCampanha(evento.realizadoEm);
    let motivo: DecisaoHabitoCampanha["motivo"] = null;
    if (diasPorDupla.has(chaveDia)) motivo = "cap_dupla_dia";
    else if ((porSemana.get(seg) ?? 0) >= 2) motivo = "cap_semana";
    else if (creditos.length >= 4) motivo = "cap_campanha";

    if (motivo) {
      decisoes.push({
        encontroId: evento.encontroId,
        duplaId: evento.duplaId,
        elegivel: true,
        creditado: false,
        motivo,
      });
      continue;
    }

    diasPorDupla.add(chaveDia);
    porSemana.set(seg, (porSemana.get(seg) ?? 0) + 1);
    creditos.push({
      chave: `habito:${evento.encontroId}`,
      pontos: 10,
      origem: "derivado",
    });
    decisoes.push({
      encontroId: evento.encontroId,
      duplaId: evento.duplaId,
      elegivel: true,
      creditado: true,
      motivo: null,
    });
  }

  return { creditos, decisoes };
}

function creditosBaseAdulta(base: BaseAdultaCampanha): CreditoCampanha[] {
  const creditos: CreditoCampanha[] = [];
  if (base.acessoOnboarding) {
    creditos.push({ chave: "base:acesso_onboarding", pontos: 20, origem: "derivado" });
  }
  if (base.termoAssinado) {
    creditos.push({ chave: "base:termo", pontos: 30, origem: "derivado" });
  }
  if (base.perfilCompleto) {
    creditos.push({ chave: "base:perfil", pontos: 15, origem: "derivado" });
  }
  return creditos;
}

export function derivarCreditosAdulto(input: {
  trilha: TrilhaAdultaCampanha;
  base: BaseAdultaCampanha;
  estoque?: EstoqueS0Campanha;
  eventosHabito?: EventoHabitoCampanha[];
  papel?: FatosPapelCampanha;
  janela: JanelaCampanha;
}): CreditoCampanha[] {
  const creditos = creditosBaseAdulta(input.base);
  const temDupla = input.trilha === "mentor_com_dupla" || input.trilha === "hibrido_com_dupla";
  if (temDupla && input.estoque) creditos.push(...creditosRegularizacao(input.estoque));
  if (temDupla) {
    creditos.push(...derivarCreditosHabito(input.eventosHabito ?? [], input.janela).creditos);
  }
  if (input.trilha === "mentor_sem_dupla" && input.papel?.disponibilidadePreenchida) {
    creditos.push({ chave: "papel:disponibilidade", pontos: 15, origem: "derivado" });
  }
  if (
    (input.trilha === "especialista" || input.trilha === "hibrido_com_dupla") &&
    input.papel?.gradeEspecialistaPreenchida
  ) {
    creditos.push({ chave: "papel:grade_especialista", pontos: 20, origem: "derivado" });
  }
  if (input.papel?.feedbackEnviado) {
    creditos.push({ chave: "fechamento:feedback", pontos: 5, origem: "derivado" });
  }
  return creditos;
}

/** Trilha do jovem: autorização do responsável é propositalmente ignorada;
 *  só ações sob controle do próprio jovem entram. */
export function derivarCreditosJovem(fatos: FatosJovemCampanha): CreditoCampanha[] {
  const creditos: CreditoCampanha[] = [];
  if (fatos.onboardingConcluido) {
    creditos.push({ chave: "jovem:onboarding", pontos: 20, origem: "derivado" });
  }
  if (fatos.disponibilidadePreenchida) {
    creditos.push({ chave: "jovem:disponibilidade", pontos: 15, origem: "derivado" });
  }
  if (fatos.termoProprioAssinado) {
    creditos.push({ chave: "jovem:documento_proprio", pontos: 20, origem: "derivado" });
  }
  if (fatos.existeEncontroAvaliavel && fatos.avaliacaoEnviada) {
    creditos.push({ chave: "jovem:avaliacao_encontro", pontos: 10, origem: "derivado" });
  }
  if (fatos.feedbackEnviado) {
    creditos.push({ chave: "jovem:feedback", pontos: 5, origem: "derivado" });
  }
  return creditos;
}
