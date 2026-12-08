import type { Metadata } from "next";
import {
  normalizarEstadoDemo,
  obterDadosRetroDemo,
} from "@/components/retrospectiva/fixtures-demo";
import { StoriesPlayer } from "@/components/retrospectiva/stories-player";
import type { RetroBackend } from "@/lib/retrospectiva-shader/cena";

export const metadata: Metadata = {
  title: "Minha retrospectiva · Demonstração",
  robots: { index: false, follow: false },
};

function normalizarBackend(
  valor: string | string[] | undefined,
  estado: "completo" | "comecando" | "poster",
): RetroBackend | "auto" {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (
    bruto === "auto" ||
    bruto === "webgpu" ||
    bruto === "webgl2" ||
    bruto === "poster"
  ) {
    return bruto;
  }
  return estado === "poster" ? "poster" : "auto";
}

export default async function DemoMinhaRetrospectivaPage({
  searchParams,
}: {
  searchParams: Promise<{
    estado?: string | string[];
    cena?: string | string[];
    liza?: string | string[];
    seed?: string | string[];
    backend?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  const estado = normalizarEstadoDemo(sp.estado);
  const dados = obterDadosRetroDemo(estado, sp.seed, sp.liza);
  const forcarBackend = normalizarBackend(sp.backend, estado);

  return <StoriesPlayer key={[estado, dados.seed, sp.cena, sp.liza, forcarBackend].join("|")} dados={dados} forcarBackend={forcarBackend} cenaInicial={typeof sp.cena === "string" ? sp.cena : undefined} />;
}
