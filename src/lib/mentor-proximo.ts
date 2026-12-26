import { limboFechado } from "./agenda-minha";
import {
  cobertosDaDupla,
  encontroTemConteudo,
  linkSeguro,
  numerosRegularizadosDaDupla,
  podeEntrarAgora,
} from "./ciclo";
import { encontrosPrevistos } from "./proximo-encontro";
import type { CicloEvento, Dupla, Encontro } from "./types";

/** O próximo encontro marcado, visto pelo mentor no Início e na ficha.
 *  `encontros` são as rows da dupla já com a regularização aplicada. */
export function momentoDoMentor(
  encontros: Encontro[],
  semRegistro: Encontro | null | undefined,
  agora: Date
) {
  const cobertos = cobertosDaDupla(encontros);
  // o horário previsto já acabou = é registro pendente, não "próximo" (a
  // lista de previstos segura a row por 2h depois do início)
  const proximo =
    encontrosPrevistos(encontros, agora).find(
      (e) =>
        !encontroTemConteudo(e, cobertos) &&
        !limboFechado(e, agora.getTime(), cobertos)
    ) ?? null;
  return {
    proximo,
    /** link da chamada, só dentro da janela de entrar */
    chamada:
      proximo && podeEntrarAgora(proximo.data_hora, agora)
        ? linkSeguro(proximo.link)
        : null,
    comecou:
      !!proximo?.data_hora && new Date(proximo.data_hora).getTime() <= agora.getTime(),
    /** pendência que é de OUTRO encontro que não o próximo */
    registroAntigo:
      semRegistro && semRegistro.id !== proximo?.id ? semRegistro : null,
  };
}

/** De qual encontro é o botão principal do cabeçalho da ficha: o que ele já
 *  oferece não se repete na aba Agora, e o que ele deixou de fora aparece lá. */
export function acaoDoCabecalho({
  doMentor,
  momento,
  semRegistro,
  vaiAgendar,
  chamadaHoje,
}: {
  /** mentor da dupla, com a dupla ativa: só ele tem esse botão */
  doMentor: boolean;
  momento: ReturnType<typeof momentoDoMentor>;
  semRegistro: Encontro | null | undefined;
  vaiAgendar: boolean;
  chamadaHoje: Encontro | null;
}): { chamadaDe: string | null; registroDe: string | null } {
  const nada = { chamadaDe: null, registroDe: null };
  if (!doMentor) return nada;
  if (momento.chamada) return { ...nada, chamadaDe: momento.proximo?.id ?? null };
  if (semRegistro) return { ...nada, registroDe: semRegistro.id };
  if (vaiAgendar) return nada;
  return { ...nada, chamadaDe: chamadaHoje?.id ?? null };
}

/** Primeiro nº do ciclo sem row realizada, agendada ou remarcada e sem
 *  regularização: o "agendar outro" com um encontro já marcado. Recomeça no 1º
 *  passo oficial, como o `alvoAgendamento`, pra nunca pular um buraco atrás. */
export function proximoNumeroLivre(
  dupla: Dupla,
  eventosDaDupla: CicloEvento[],
  total: number
): number | null {
  const oficiais = eventosDaDupla
    .filter((e) => e.tipo === "encontro" && e.numero != null)
    .sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));
  const ocupados = new Set([
    ...dupla.encontros
      .filter((e) => ["realizado", "agendado", "remarcado"].includes(e.status))
      .map((e) => e.numero),
    ...numerosRegularizadosDaDupla(
      dupla,
      dupla.trilha === "especialista" ? [] : new Set(oficiais.map((e) => e.numero!))
    ),
  ]);
  for (let n = oficiais.find((e) => e.data != null)?.numero ?? 1; n <= total; n++) {
    if (!ocupados.has(n)) return n;
  }
  return null;
}
