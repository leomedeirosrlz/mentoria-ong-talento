import type { PassoGuia } from "@/lib/ciclo";
import type { CicloEvento, Dupla, Material } from "@/lib/types";

/** O que as peças do calendário leem em comum. */
export type CtxCalendario = {
  ehMentor: boolean;
  ehCoord: boolean;
  hoje: string;
  agoraMs: number;
  autorNome?: string;
  /** mais de uma turma na tela: a data oficial diz de qual é */
  variasTurmas: boolean;
  materiaisPorNumero: Map<number, Material[]>;
  passoDe: (dupla: Dupla, numero: number) => PassoGuia | null;
  oficialDe: (dupla: Dupla, numero: number) => CicloEvento | null;
};

export const primeiroNome = (p: { nome: string; nome_social?: string | null } | null | undefined) =>
  (p?.nome_social || p?.nome || "").split(" ")[0];

export const nomeUsual = (p: { nome: string; nome_social?: string | null }) =>
  p.nome_social || p.nome;

/** Nome curto de quem é o encontro: o jovem pro mentor, a dupla pra equipe. */
export const comQuem = (dupla: Dupla, ehMentor: boolean) =>
  ehMentor
    ? primeiroNome(dupla.mentorado)
    : `${primeiroNome(dupla.mentor)} e ${primeiroNome(dupla.mentorado)}`;
