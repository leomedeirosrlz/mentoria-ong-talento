// O que o jovem vê e edita em "Seus dados": um item por linha, na ordem da
// tela. A mesma lista dá o "Adicionar", o "Faltam N dados" e o "Completar".

import { disponibilidadeVazia } from "@/lib/ciclo";
import { enderecoCivilCompleto } from "@/lib/endereco-civil";
import type { Disponibilidade, Endereco } from "@/lib/types";

export type DadosDoJovem = {
  nome: string;
  nomeSocial: string;
  whatsapp: string;
  cidade: string;
  uf: string;
  interesses: string[];
  bio: string;
  /** null = a coordenação ainda está ativando a ficha: nada dela se edita */
  ficha: {
    disponibilidade: Disponibilidade | null;
    objetivos: string;
    motivacao: string;
    escolaridade: string;
    endereco: Endereco | null;
  } | null;
};

export const TITULOS = {
  nome_social: "Como te chamar",
  whatsapp: "WhatsApp",
  local: "Cidade e estado",
  interesses: "Interesses",
  bio: "Apresentação",
  disponibilidade: "Disponibilidade",
  objetivos: "Objetivos",
  motivacao: "Motivação",
  escolaridade: "Escolaridade",
  endereco: "Endereço",
} as const;

export type Campo = keyof typeof TITULOS;

const DA_FICHA = ["objetivos", "motivacao", "escolaridade"] as const;

/** Na ordem da tela. `nome_social` nunca falta: sem apelido, vale o nome. */
export function camposQueFaltam(d: DadosDoJovem): Campo[] {
  const falta: [Campo, boolean][] = [
    ["whatsapp", !d.whatsapp.trim()],
    ["local", !d.cidade.trim() || !d.uf.trim()],
    ["endereco", !!d.ficha && !enderecoCivilCompleto(d.ficha.endereco)],
    ["interesses", d.interesses.length === 0],
    ["bio", !d.bio.trim()],
  ];
  if (d.ficha)
    falta.push(
      ["disponibilidade", disponibilidadeVazia(d.ficha.disponibilidade)],
      ["objetivos", !d.ficha.objetivos.trim()],
      ["motivacao", !d.ficha.motivacao.trim()],
      ["escolaridade", !d.ficha.escolaridade]
    );
  return falta.filter(([, f]) => f).map(([c]) => c);
}

// a ordem das linhas na tela
const ORDEM = Object.keys({
  nome_social: 0,
  whatsapp: 0,
  local: 0,
  endereco: 0,
  interesses: 0,
  bio: 0,
  disponibilidade: 0,
  objetivos: 0,
  motivacao: 0,
  escolaridade: 0,
} satisfies Record<Campo, 0>) as Campo[];

/** O próximo vazio abaixo do atual. Não volta: o que a pessoa deixou em
 *  branco não é oferecido de novo na mesma passada. */
export function proximoQueFalta(d: DadosDoJovem, atual: Campo): Campo | undefined {
  const depois = ORDEM.slice(ORDEM.indexOf(atual) + 1);
  return camposQueFaltam(d).find((c) => depois.includes(c));
}

/** O FormData de uma edição. `updateMeuPerfil` só grava as chaves que chegam;
 *  `salvarFichaJovem` zera o que não vier, então os três campos da ficha
 *  descem sempre juntos, com o valor atual nos que não foram mexidos. */
export function montarEnvio(
  campo: Campo,
  editado: FormData,
  atual: DadosDoJovem
): FormData {
  if (!(DA_FICHA as readonly string[]).includes(campo)) return editado;
  const fd = new FormData();
  for (const k of DA_FICHA)
    fd.set(k, String(editado.get(k) ?? atual.ficha?.[k] ?? ""));
  return fd;
}
