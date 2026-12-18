import { criarCenaRetro, type RetroCenaId } from "@/lib/retrospectiva-shader/cena";
import type { Trilha } from "@/lib/types";

// Cores-mestras da identidade aplicada da Realiza (roteiro de lançamento).
export const MARCA = { lima: "#a0c644", amarelo: "#ffd531", tinta: "#323232", papel: "#f3f4ef" } as const;
const { lima, amarelo, tinta, papel } = MARCA;

export type RegistroTinta = {
  papel: string;
  sombra: string;
  luz: string;
  tinta: string;
  texto: string;
  angulo: number;
  foco: number;
  material: RetroCenaId;
};

export const TINTAS = {
  abertura:          { papel: "#22251e", sombra: lima, luz: amarelo, tinta: amarelo, texto: papel, angulo: -0.10, foco: 0.45, material: "capa" },
  primeira_conversa: { papel: "#292a25", sombra: amarelo, luz: "#ffed9d", tinta: amarelo, texto: papel, angulo: 0.13, foco: 0.55, material: "panorama" },
  intervalo:         { papel, sombra: "#dce4c3", luz: lima, tinta: "#466020", texto: tinta, angulo: 0.04, foco: 0.5, material: "intervalo" },
  encontros_horas:   { papel: "#1c2c25", sombra: lima, luz: amarelo, tinta: amarelo, texto: papel, angulo: 0.0, foco: 0.5, material: "arte_final" },
  assuntos:          { papel: "#153235", sombra: "#57988b", luz: lima, tinta: "#cadf91", texto: papel, angulo: 0.06, foco: 0.48, material: "afinidade" },
  perfil:            { papel: amarelo, sombra: "#929b2d", luz: "#54682a", tinta: "#354323", texto: "#292b23", angulo: 0.10, foco: 0.46, material: "perfil" },
  combinados:        { papel: "#252c20", sombra: lima, luz: "#e1eab7", tinta: lima, texto: papel, angulo: 0.06, foco: 0.54, material: "dobras" },
  roda:              { papel: "#173236", sombra: "#599a86", luz: lima, tinta: "#c5df8d", texto: papel, angulo: -0.08, foco: 0.43, material: "arcos" },
  liza:              { papel: "#e9eecf", sombra: "#a0c644", luz: "#ffd531", tinta: "#486027", texto: "#2c3325", angulo: 0.06, foco: 0.55, material: "selo_postal" },
  escolha:           { papel: "#30312b", sombra: "#79834b", luz: amarelo, tinta: amarelo, texto: papel, angulo: -0.05, foco: 0.44, material: "fotograma" },
  card:              { papel: "#222420", sombra: lima, luz: amarelo, tinta: lima, texto: papel, angulo: 0.0, foco: 0.50, material: "moldura" },
  virada_capitulo:   { papel, sombra: "#cfdcb0", luz: lima, tinta: "#3b521c", texto: "#2a2d24", angulo: 0.08, foco: 0.50, material: "travessia" },
} as const satisfies Record<string, RegistroTinta>;

/** Etapas extras exclusivas da edição agregada que compartilham matrizes já existentes no atlas. */
export const TINTAS_AGREGADAS = {
  competencias: { papel: "#162c2e", sombra: "#4d8a7e", luz: "#c9e08b", tinta: "#d4e89c", texto: papel, angulo: -0.05, foco: 0.48, material: "arcos" },
  plano:        { papel: "#17293a", sombra: "#4a7f9c", luz: amarelo, tinta: "#f3d96a", texto: papel, angulo: 0.04, foco: 0.52, material: "constelacao" },
  registros:    { papel: "#232924", sombra: "#6b8550", luz: "#e8dd98", tinta: "#dbe6a8", texto: papel, angulo: -0.04, foco: 0.46, material: "fotograma" },
  // Uma matriz por cena na história pessoal: nenhuma tela repete o fundo da outra.
  tempo_juntos: { papel: "#f1f0e4", sombra: "#d9dfb5", luz: amarelo, tinta: "#4b5f22", texto: tinta, angulo: 0.05, foco: 0.5, material: "panorama" },
  sentimentos:  { papel: amarelo, sombra: "#929b2d", luz: "#54682a", tinta: "#354323", texto: "#292b23", angulo: 0.10, foco: 0.46, material: "perfil" },
  visao:        { papel: "#eef1dc", sombra: "#aacb55", luz: amarelo, tinta: "#3f5a1c", texto: tinta, angulo: 0.04, foco: 0.52, material: "horizonte" },
  sessoes:      { papel: "#12272b", sombra: "#3e7d73", luz: "#cbe08c", tinta: "#d7ea9b", texto: papel, angulo: -0.06, foco: 0.5, material: "travessia" },
  fecho:        { papel: "#f4efdc", sombra: "#e3c75a", luz: lima, tinta: "#4f5d24", texto: "#2c3325", angulo: -0.06, foco: 0.5, material: "fotograma" },
  // Spec 034: horas claras entre as sessões e os assuntos (ambos escuros);
  // o apelido em lima, para não repetir o amarelo dos sentimentos logo depois.
  horas:        { papel: "#e9efd2", sombra: "#aacb55", luz: amarelo, tinta: "#38501a", texto: tinta, angulo: -0.05, foco: 0.5, material: "horizonte" },
  persona:      { papel: lima, sombra: "#6f8f2a", luz: amarelo, tinta: "#26330f", texto: "#232a18", angulo: 0.08, foco: 0.47, material: "perfil" },
} as const satisfies Record<string, RegistroTinta>;

export type EtapaRetroId = keyof typeof TINTAS;
export type EtapaAgregadaId = EtapaRetroId | keyof typeof TINTAS_AGREGADAS;

const ETAPAS_TINTAS_VARIANTES = new Set<EtapaAgregadaId>([
  "abertura",
  "primeira_conversa",
  "encontros_horas",
  "assuntos",
  "combinados",
]);

function rgb(hex: string): [number, number, number] {
  const cor = Number.parseInt(hex.slice(1), 16);
  return [(cor >> 16) / 255, ((cor >> 8) & 255) / 255, (cor & 255) / 255];
}

export function paletaDaEtapaAgregada({
  etapa,
  trilha = "dpp",
  papelLeitor = "jovem",
}: {
  etapa: EtapaAgregadaId;
  trilha?: Trilha;
  papelLeitor?: "jovem" | "mentor";
}): RegistroTinta {
  const base: RegistroTinta =
    etapa in TINTAS
      ? TINTAS[etapa as EtapaRetroId]
      : TINTAS_AGREGADAS[etapa as keyof typeof TINTAS_AGREGADAS];

  if (trilha === "especialista") {
    if (etapa === "virada_capitulo") {
      return {
        ...base,
        papel: "#eef3ef",
        sombra: "#9cc2b8",
        luz: lima,
        tinta: "#1e4b45",
        texto: "#1b2826",
      };
    }
    if (ETAPAS_TINTAS_VARIANTES.has(etapa)) {
      return {
        ...base,
        papel: "#12272b",
        sombra: "#3e7d73",
        luz: "#cbe08c",
        tinta: "#d7ea9b",
        texto: papel,
      };
    }
  }

  if (papelLeitor === "mentor") {
    if (etapa === "virada_capitulo") {
      return {
        ...base,
        papel: "#eff1ea",
        sombra: "#c6cfa8",
        luz: lima,
        tinta: "#35491e",
        texto: "#232820",
      };
    }
    if (ETAPAS_TINTAS_VARIANTES.has(etapa)) {
      return {
        ...base,
        papel: "#1c231f",
        sombra: "#637f46",
        luz: "#efe29e",
        tinta: "#d5e59a",
        texto: papel,
      };
    }
  }

  return base;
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

export function vidroDoCapitulo({
  etapa,
  seed,
  trilha = "dpp",
  papel = "jovem",
  indiceCapitulo = 0,
  ordemNarrativa,
  comecando = false,
}: {
  etapa: EtapaAgregadaId;
  seed: string;
  trilha?: Trilha;
  papel?: "jovem" | "mentor";
  indiceCapitulo?: number;
  ordemNarrativa?: number;
  comecando?: boolean;
}) {
  const t = paletaDaEtapaAgregada({ etapa, trilha, papelLeitor: papel });
  const seedCap = indiceCapitulo > 0 ? `${seed}::cap-${indiceCapitulo}` : seed;
  const cena = criarCenaRetro({ id: t.material, seed: seedCap, comecando });
  const deslocamentoRotacao =
    indiceCapitulo === 0
      ? 0
      : (indiceCapitulo % 2 === 0 ? -1 : 1) * Math.min(0.06, 0.03 * indiceCapitulo);
  return {
    ...cena,
    ordemNarrativa:
      ordemNarrativa ??
      (etapa in TINTAS
        ? Object.keys(TINTAS).indexOf(etapa)
        : Object.keys(TINTAS).length + Object.keys(TINTAS_AGREGADAS).indexOf(etapa)),
    rotacao: Number((t.angulo + deslocamentoRotacao).toFixed(3)),
    ancora: [t.foco, cena.ancora[1]] as [number, number],
    corProfundidade: rgb(t.papel),
    corLima: rgb(t.sombra),
    corAmarelo: rgb(t.luz),
  };
}
