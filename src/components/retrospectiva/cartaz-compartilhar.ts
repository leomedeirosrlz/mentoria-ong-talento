// Compartilhar/baixar o PNG do cartaz agregado — a mesma ação para a cena
// final dos stories (que já tem o canvas desenhado na tela, com cache) e
// para o card do modo linear (que imprime o PNG sob demanda, sem canvas
// na tela). Só o desenho (`imprimirCartazAgregado`) e a fonte do arquivo
// diferem; share, fallback de download e mensagens são estes aqui.

import { toast } from "sonner";
import type { CartaoEdicao } from "@/lib/retrospectiva-edicao-cenas";
import type { DestaquesCartaoAgregado } from "@/lib/retrospectiva-agregada-telas";
import {
  CARTAZ_AGREGADO_INICIAL,
  imprimirCartazAgregado,
  modelosDoCartazAgregado,
  type ModeloCartazAgregado,
  type PreferenciasCartazAgregado,
} from "./cartaz-agregado";
import { garantirFonteMarca, prismaDoCartaz } from "./cartaz-impresso";

export function nomeArquivoCartazAgregado(
  modelo: ModeloCartazAgregado,
  formato: PreferenciasCartazAgregado["formato"],
) {
  return `realiza-${modelo}-${formato.replace(":", "x")}.png`;
}

export function baixarArquivo(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function ehCancelamentoShare(erro: unknown) {
  return (
    (erro instanceof Error ||
      (typeof DOMException !== "undefined" && erro instanceof DOMException)) &&
    erro.name === "AbortError"
  );
}

export function podeCompartilharArquivo(png: File) {
  return (
    typeof navigator.share === "function" &&
    Boolean(navigator.canShare?.({ files: [png] }))
  );
}

export type ResultadoCompartilhar = "compartilhou" | "baixou" | "cancelou";

/** Web Share com o PNG; sem suporte, baixa (o gesto já é o do clique). */
export async function compartilharArquivo(
  png: File,
  titulo: string,
): Promise<ResultadoCompartilhar> {
  if (podeCompartilharArquivo(png)) {
    try {
      await navigator.share({ title: titulo, files: [png] });
      return "compartilhou";
    } catch (erro) {
      if (ehCancelamentoShare(erro)) return "cancelou";
      throw erro;
    }
  }
  baixarArquivo(png);
  toast.info("Compartilhamento não disponível aqui — imagem baixada.");
  return "baixou";
}

/** Preferências do cartaz padrão, as mesmas do mount da cena final:
 *  primeiro modelo disponível e nome só para o papel jovem com nome. */
export function preferenciasPadraoCartazAgregado(
  payload: CartaoEdicao,
  destaques: DestaquesCartaoAgregado,
): PreferenciasCartazAgregado {
  return {
    ...CARTAZ_AGREGADO_INICIAL,
    modelo:
      modelosDoCartazAgregado(payload, destaques)[0]?.id ??
      CARTAZ_AGREGADO_INICIAL.modelo,
    nome: payload.papel === "jovem" && Boolean(payload.nome),
  };
}

/** Gera o PNG do cartaz fora da tela, com a mesma impressão da cena final.
 *  Para superfícies sem canvas montado (modo linear). */
export async function gerarPngAgregado(
  payload: CartaoEdicao,
  destaques: DestaquesCartaoAgregado,
): Promise<File> {
  const moldura = prismaDoCartaz();
  if (!moldura.complete) await moldura.decode();
  await garantirFonteMarca();
  const preferencias = preferenciasPadraoCartazAgregado(payload, destaques);
  const canvas = document.createElement("canvas");
  if (!imprimirCartazAgregado(canvas, payload, destaques, preferencias)) {
    throw new Error("arte");
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("png");
  return new File(
    [blob],
    nomeArquivoCartazAgregado(preferencias.modelo, preferencias.formato),
    { type: "image/png" },
  );
}
