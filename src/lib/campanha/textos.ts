export function textoProgressoPontos(pontos: number, teto: number): string {
  return `Seus pontos: ${pontos} de ${teto}`;
}

export function textoEstadoConsolidacao(
  estado: "consolidado" | "a_consolidar"
): string {
  return estado === "consolidado" ? "consolidado" : "a consolidar";
}

export function textoFaltamRequisitos(requisitos: string[]): string | null {
  if (requisitos.length === 0) return null;
  if (requisitos.length === 1) return `Falta 1 requisito: ${requisitos[0]}`;
  return `Faltam ${requisitos.length} requisitos: ${requisitos.join(", ")}`;
}

export const COPY_PONTOS = {
  comoCalculamos: "Os pontos medem seu esforço. Os brindes dependem dos requisitos.",
  semBeneficioMaterial:
    "Pontos não destravam kit, prioridade, cor nem benefício adicional.",
} as const;

export function copyKitEmEspera(confirmacaoEm: string): string {
  return `Requisitos cumpridos · confirmação em ${confirmacaoEm}`;
}

export const COPY_KIT_EM_REVISAO = "Em revisão pela coordenação";
