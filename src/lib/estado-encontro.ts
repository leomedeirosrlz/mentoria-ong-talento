import type { Encontro } from "@/lib/types";
import { encontroTemConteudo } from "@/lib/ciclo";
import { limboAberto } from "@/lib/agenda-minha";

/** Estado visual de um encontro de dupla no calendário (REALIZA-342) — um
 *  status só, no lugar de "status do encontro" + "status do registro":
 *  - agendado: marcado e ainda por vir
 *  - pendente: já devia ter acontecido e falta o registro (realizado sem
 *    registro OU limbo: agendado vencido sem registro)
 *  - registrado: realizado com o registro do mentor entregue
 *  - regularizado: passo regularizado por resumo (neutro, sem virar realizado)
 *  - nao_aconteceu: não aconteceu/cancelado
 *  O limbo entra como pendente pra cor bater com a contagem dos buckets. */
export type EstadoEncontro =
  | "agendado"
  | "pendente"
  | "registrado"
  | "regularizado"
  | "nao_aconteceu";

function emAbertoVencido(
  e: Encontro,
  agoraMs: number,
  cobertos?: Map<number, number>
): boolean {
  return (
    (e.status === "agendado" || e.status === "remarcado") &&
    e.data_hora != null &&
    new Date(e.data_hora).getTime() < agoraMs &&
    !encontroTemConteudo(e, cobertos)
  );
}

/** Precedência da regularização para exibição de linha/passo: fato real
 *  (`realizado` com registro/cobertura) e compromisso futuro (`agendado`/
 *  `remarcado` não vencido) sempre vencem; sem row, limbo vencido, realizado
 *  sem registro ou `nao_aconteceu`/`cancelado` seguem como regularizados. */
export function passoRegularizadoVisual(
  encontro: Encontro | null,
  regularizadoPasso = false,
  cobertos?: Map<number, number>,
  agoraMs = Date.now()
): boolean {
  if (!regularizadoPasso && !encontro?.regularizado) return false;
  if (!encontro) return true;
  if (encontro.status === "realizado")
    return !encontroTemConteudo(encontro, cobertos);
  if (encontro.status === "agendado" || encontro.status === "remarcado")
    return emAbertoVencido(encontro, agoraMs, cobertos);
  return true;
}

export function estadoDoEncontro(
  e: Encontro,
  agoraMs: number,
  /** Sessão combinada (018): mapa nº coberto → âncora da dupla. O coberto
   *  tem conteúdo via âncora — sem o mapa ele pinta "falta o registro". */
  cobertos?: Map<number, number>
): EstadoEncontro {
  if (e.status === "realizado") {
    if (encontroTemConteudo(e, cobertos)) return "registrado";
    return e.regularizado ? "regularizado" : "pendente";
  }
  const emAberto = e.status === "agendado" || e.status === "remarcado";
  if (emAberto && !emAbertoVencido(e, agoraMs, cobertos)) return "agendado";
  if (e.regularizado) return "regularizado";
  if (limboAberto(e, agoraMs, cobertos)) return "pendente";
  return "nao_aconteceu";
}

export const ROTULO_ESTADO_ENCONTRO: Record<EstadoEncontro, string> = {
  agendado: "agendado",
  pendente: "falta o registro",
  registrado: "registrado",
  regularizado: "regularizado por resumo",
  nao_aconteceu: "não aconteceu",
};

/** Estado do encontro previsto pra uma semana, visto pelo mentor — agrega
 *  as duplas dele (uma entrada por dupla: o encontro daquele nº ou null se
 *  ainda não existe). A semana já começou e o encontro não foi marcado nem
 *  registrado → pendente (laranja); semana futura sem agendamento → por vir.
 *  Lista vazia (coord/sup, sem dupla) → null: o indicador fica neutro. */
export type EstadoSemana =
  | "pendente"
  | "por_vir"
  | "agendado"
  | "regularizado"
  | "registrado";

export function estadoDaSemana(
  encontrosPorDupla: (Encontro | null)[],
  semanaComecou: boolean,
  agoraMs: number,
  /** Mesma posição de `encontrosPorDupla`: o mapa de cobertos daquela dupla
   *  (018) — a lista mistura duplas, então o mapa não pode ser único. */
  cobertosPorDupla?: (Map<number, number> | undefined)[],
  /** Mesma posição de `encontrosPorDupla`: indica se o número previsto da
   *  semana está coberto por regularização ativa daquela dupla. */
  regularizadosPorDupla?: (boolean | undefined)[]
): EstadoSemana | null {
  if (encontrosPorDupla.length === 0) return null;
  const porDupla = encontrosPorDupla.map((e, i): EstadoSemana => {
    const estado = e
      ? estadoDoEncontro(e, agoraMs, cobertosPorDupla?.[i])
      : null;
    if (estado === "registrado") return "registrado";
    if (estado === "agendado") return "agendado";
    if (estado === "regularizado" || regularizadosPorDupla?.[i])
      return "regularizado";
    if (estado === "pendente") return "pendente";
    // sem encontro ou não aconteceu: o nº segue devendo reposição
    return semanaComecou ? "pendente" : "por_vir";
  });
  // o pior estado acionável manda — pendente > por_vir > agendado > regularizado > registrado
  for (const s of ["pendente", "por_vir", "agendado", "regularizado"] as const)
    if (porDupla.includes(s)) return s;
  return "registrado";
}
