import { criarCenaRetro, type RetroCenaId } from "@/lib/retrospectiva-shader/cena";

// Fundo, luz difusa e reflexo estreito do vidro. A inclinação e o foco mudam o corte da luz.
export const TINTAS = {
  abertura:          { papel: "#171521", sombra: "#8d73ef", luz: "#c1fa80", tinta: "#cbf59e", texto: "#fff9ee", angulo: -0.19, foco: 0.32, material: "capa" },
  primeira_conversa: { papel: "#24182c", sombra: "#ca669d", luz: "#ffb377", tinta: "#ffd3ad", texto: "#fff3e3", angulo: 0.22, foco: 0.64, material: "panorama" },
  intervalo:         { papel: "#161e2b", sombra: "#456696", luz: "#afd1d1", tinta: "#c0e6de", texto: "#fff2df", angulo: 0.49, foco: 0.72, material: "capa" },
  assuntos:          { papel: "#112327", sombra: "#428b9a", luz: "#aed9f5", tinta: "#b9e1f4", texto: "#f0f4e9", angulo: -0.34, foco: 0.65, material: "afinidade" },
  perfil:            { papel: "#24172a", sombra: "#b15199", luz: "#ffc762", tinta: "#ffcf8a", texto: "#fff3dd", angulo: 0.08, foco: 0.45, material: "arte_final" },
  encontros_horas:   { papel: "#251720", sombra: "#e25c55", luz: "#ffcd66", tinta: "#ffbf83", texto: "#fff4e3", angulo: -0.48, foco: 0.27, material: "arte_final" },
  combinados:        { papel: "#21192b", sombra: "#9871e4", luz: "#f8a6ce", tinta: "#e5bbf7", texto: "#fff3ed", angulo: 0.62, foco: 0.62, material: "afinidade" },
  roda:              { papel: "#102523", sombra: "#3caa9b", luz: "#ccf18b", tinta: "#c5efa6", texto: "#f4f4de", angulo: -0.08, foco: 0.46, material: "panorama" },
  escolha:           { papel: "#1d1a2d", sombra: "#8c87e5", luz: "#ffb198", tinta: "#ffc7aa", texto: "#fff4e0", angulo: 0.38, foco: 0.35, material: "arte_final" },
  card:              { papel: "#131d1c", sombra: "#65998d", luz: "#cfddab", tinta: "#d0efaf", texto: "#f9f4df", angulo: -0.57, foco: 0.66, material: "afinidade" },
} as const satisfies Record<string, {
  papel: string; sombra: string; luz: string; tinta: string; texto: string;
  angulo: number; foco: number; material: RetroCenaId;
}>;

export type EtapaRetroId = keyof typeof TINTAS;

function rgb(hex: string): [number, number, number] {
  const cor = Number.parseInt(hex.slice(1), 16);
  return [(cor >> 16) / 255, ((cor >> 8) & 255) / 255, (cor & 255) / 255];
}

export function vidroDaEtapa(etapa: EtapaRetroId, seed: string, comecando: boolean) {
  const t = TINTAS[etapa];
  const cena = criarCenaRetro({ id: t.material, seed, comecando });
  return {
    ...cena,
    rotacao: t.angulo,
    ancora: [t.foco, cena.ancora[1]] as [number, number],
    corProfundidade: rgb(t.papel),
    corLima: rgb(t.sombra),
    corAmarelo: rgb(t.luz),
  };
}
