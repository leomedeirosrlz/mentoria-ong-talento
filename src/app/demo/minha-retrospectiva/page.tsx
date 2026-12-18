import type { Metadata } from "next";
import { BannerCarousel } from "@/components/destaques/banner-carousel";
import { CONVITE_RETROSPECTIVA } from "@/lib/destaques";
import {
  normalizarEstadoDemo,
  normalizarModoAgregadoDemo,
  obterCenasAgregadasDemo,
  obterDadosRetroDemo,
} from "@/components/retrospectiva/fixtures-demo";
import { StoriesPlayer } from "@/components/retrospectiva/stories-player";
import { StoriesPlayerAgregado } from "@/components/retrospectiva/stories-player-agregado";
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
    entrada?: string | string[];
    estado?: string | string[];
    modo?: string | string[];
    cena?: string | string[];
    liza?: string | string[];
    seed?: string | string[];
    backend?: string | string[];
  }>;
}) {
  const sp = await searchParams;
  if (sp.entrada === "banner") {
    const convite = { ...CONVITE_RETROSPECTIVA, acaoPrincipal: {
      ...CONVITE_RETROSPECTIVA.acaoPrincipal, href: "/demo/minha-retrospectiva",
    } };
    return (
      <main className="mx-auto grid min-h-dvh w-full max-w-4xl content-center px-4 sm:px-8">
        <BannerCarousel itens={[convite]} superficie="jovem" />
      </main>
    );
  }
  const estado = normalizarEstadoDemo(sp.estado);
  const forcarBackend = normalizarBackend(sp.backend, estado);
  const modoAgregado = normalizarModoAgregadoDemo(sp.modo);
  if (modoAgregado) {
    const cenas = obterCenasAgregadasDemo(modoAgregado);
    const seedBruta = Array.isArray(sp.seed) ? sp.seed[0] : sp.seed;
    const seed =
      seedBruta && seedBruta.trim().length > 0
        ? seedBruta.trim()
        : modoAgregado;
    return (
      <StoriesPlayerAgregado
        key={[modoAgregado, seed, sp.cena, forcarBackend].join("|")}
        cenas={cenas}
        forcarBackend={forcarBackend}
        telaInicial={typeof sp.cena === "string" ? sp.cena : undefined}
        seed={seed}
        sairPara="/demo"
      />
    );
  }
  const dados = obterDadosRetroDemo(estado, sp.seed, sp.liza);

  return <StoriesPlayer key={[estado, dados.seed, sp.cena, sp.liza, forcarBackend].join("|")} dados={dados} forcarBackend={forcarBackend} cenaInicial={typeof sp.cena === "string" ? sp.cena : undefined} />;
}
