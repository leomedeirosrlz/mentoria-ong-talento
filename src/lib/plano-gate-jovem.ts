import type { JovemJornadaDados } from "./jornada";
import { montarPlanoEmDia } from "./plano-em-dia";
import type { JovemEncontro, JovemRecesso } from "./queries-jovem";
import type { CicloEvento, Dupla, DuplaRegularizacao, JovemDupla } from "./types";

/** Portão real do cartão "Pra ficar em dia" da agenda do mentorado. Fica
 *  compartilhado porque outras superfícies podem apontar para a âncora sem
 *  adivinhar se ela existirá: a régua é a mesma projeção definer usada pela
 *  agenda (passos oficiais da jornada, recessos e encontro realizado já
 *  conta como coberto para o jovem). */
export function mostrarCombinarPlanoJovem(input: {
  dupla: JovemDupla | null;
  jornada: JovemJornadaDados | null;
  encontros: readonly JovemEncontro[];
  recessos: readonly JovemRecesso[];
  regularizacao: DuplaRegularizacao | null;
  hoje?: Date;
}): boolean {
  const { dupla, jornada, encontros, recessos, regularizacao } = input;
  if (!dupla?.cronograma_id || jornada?.dupla_id !== dupla.id) return false;

  const eventos: CicloEvento[] = [
    ...jornada.cronograma
      .filter((evento) => evento.tipo !== "recesso")
      .map((evento, indice) => ({
        id: `jornada-${indice}`,
        cronograma_id: dupla.cronograma_id!,
        tipo: evento.tipo,
        numero: evento.numero,
        data: evento.data,
        data_fim: null,
        status: "pendente" as const,
        observacao: null,
        ordem: indice,
        titulo: evento.numero != null ? `${evento.numero}º encontro` : "",
        fase: evento.fase,
        instrumentos: evento.instrumentos,
      })),
    ...recessos.map((recesso, indice) => ({
      id: recesso.ciclo_evento_id,
      cronograma_id: dupla.cronograma_id!,
      tipo: "recesso" as const,
      numero: null,
      data: recesso.data,
      data_fim: recesso.data_fim,
      status: "pendente" as const,
      observacao: null,
      ordem: 10_000 + indice,
      titulo: "Recesso do programa",
      fase: null,
      instrumentos: [] as string[],
    })),
  ];

  const duplaPlano = {
    trilha: "dpp",
    status: dupla.status,
    cronograma_id: dupla.cronograma_id,
    iniciada_em: dupla.iniciada_em,
    regularizacao,
    encontros: encontros
      .filter((encontro) => encontro.dupla_id === dupla.id)
      .map((encontro) => ({
        id: encontro.id,
        numero: encontro.numero,
        status: encontro.status,
        data_hora: encontro.data_hora,
        realizado_em: encontro.realizado_em,
        sessao_id: encontro.sessao_id ?? null,
        registro: encontro.status === "realizado" ? { tema: "sessão" } : null,
      })),
    recessos: recessos
      .filter((recesso) => recesso.usa != null)
      .map((recesso) => ({
        id: recesso.ciclo_evento_id,
        dupla_id: dupla.id!,
        ciclo_evento_id: recesso.ciclo_evento_id,
        usa: recesso.usa!,
        declarado_por: null,
        declarado_em: recesso.declarado_em ?? "",
      })),
  } as unknown as Dupla;

  const gate = montarPlanoEmDia({
    dupla: duplaPlano,
    eventos,
    hoje: input.hoje ?? new Date(),
  });
  return (
    gate.aplicavel === true &&
    !gate.emDia &&
    gate.passos.filter((passo) => passo.acao !== "travado").length >= 2
  );
}
