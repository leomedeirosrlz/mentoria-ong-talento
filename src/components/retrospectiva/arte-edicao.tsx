import { criarCenaRetro, type RetroCenaId } from "@/lib/retrospectiva-shader/cena";

// Cores-mestras da identidade aplicada da Realiza (roteiro de lançamento).
export const MARCA = { lima: "#a0c644", amarelo: "#ffd531", tinta: "#323232", papel: "#f3f4ef" } as const;
const { lima, amarelo, tinta, papel } = MARCA;

export const TINTAS = {
  abertura:          { papel: "#22251e", sombra: lima, luz: amarelo, tinta: amarelo, texto: papel, angulo: -0.10, foco: 0.45, material: "capa" },
  primeira_conversa: { papel: "#292a25", sombra: amarelo, luz: "#ffed9d", tinta: amarelo, texto: papel, angulo: 0.13, foco: 0.55, material: "panorama" },
  intervalo:         { papel, sombra: "#dce4c3", luz: lima, tinta: "#466020", texto: tinta, angulo: 0.04, foco: 0.5, material: "intervalo" },
  encontros_horas:   { papel: "#22251d", sombra: lima, luz: amarelo, tinta: amarelo, texto: papel, angulo: 0.0, foco: 0.5, material: "arte_final" },
  assuntos:          { papel: "#153235", sombra: "#57988b", luz: lima, tinta: "#cadf91", texto: papel, angulo: 0.06, foco: 0.48, material: "afinidade" },
  perfil:            { papel: amarelo, sombra: "#929b2d", luz: "#54682a", tinta: "#354323", texto: "#292b23", angulo: 0.10, foco: 0.46, material: "perfil" },
  combinados:        { papel: "#252c20", sombra: lima, luz: "#e1eab7", tinta: lima, texto: papel, angulo: 0.06, foco: 0.54, material: "dobras" },
  roda:              { papel: "#173236", sombra: "#599a86", luz: lima, tinta: "#c5df8d", texto: papel, angulo: -0.08, foco: 0.43, material: "arcos" },
  liza:              { papel: "#e9eecf", sombra: "#a0c644", luz: "#ffd531", tinta: "#486027", texto: "#2c3325", angulo: 0.06, foco: 0.55, material: "selo_postal" },
  escolha:           { papel: "#30312b", sombra: "#79834b", luz: amarelo, tinta: amarelo, texto: papel, angulo: -0.05, foco: 0.44, material: "fotograma" },
  card:              { papel: "#222420", sombra: lima, luz: amarelo, tinta: lima, texto: papel, angulo: 0.0, foco: 0.50, material: "moldura" },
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
    ordemNarrativa: Object.keys(TINTAS).indexOf(etapa),
    rotacao: t.angulo,
    ancora: [t.foco, cena.ancora[1]] as [number, number],
    corProfundidade: rgb(t.papel),
    corLima: rgb(t.sombra),
    corAmarelo: rgb(t.luz),
  };
}
