export function textoProgressoPontos(pontos: number, teto: number): string {
  return `${pontos} de ${teto} pts`;
}

export function textoEstadoConsolidacao(
  estado: "consolidado" | "a_consolidar"
): string {
  return estado === "consolidado" ? "confirmado" : "em confirmação";
}

export function textoFaltamRequisitos(requisitos: string[]): string | null {
  if (requisitos.length === 0) return null;
  if (requisitos.length === 1) return `Falta 1 passo: ${requisitos[0]}`;
  return `Faltam ${requisitos.length} passos: ${requisitos.join(", ")}`;
}

export const COPY_PONTOS = {
  comoCalculamos:
    "Os kits são desbloqueados pelos passos abaixo. Os pontos mostram sua jornada.",
  semBeneficioMaterial: "Os pontos não mudam seu kit nem dão vantagens extras.",
} as const;

export function copyKitEmEspera(confirmacaoEm: string): string {
  return `Passos concluídos · confirmação em ${confirmacaoEm}`;
}

export const COPY_KIT_EM_REVISAO = "Em análise pela coordenação";
