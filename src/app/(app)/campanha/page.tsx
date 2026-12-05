import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaCampanhaAdulto } from "@/components/campanha";
import { TelemetriaPaginaCampanha } from "@/components/campanha/shared/telemetria-pagina";
import { getDadosPaginaCampanhaAdulto } from "@/lib/dados-campanha";

export const metadata: Metadata = {
  title: "Campanha Deixa em dia",
};

function visualEstatico(kit: "padrao" | "completo") {
  const src =
    kit === "padrao"
      ? "/campanha-031/kits/kit-padrao-hero.webp"
      : "/campanha-031/kits/kit-completo-hero.webp";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={kit === "padrao" ? "Kit padrão da campanha" : "Kit completo da campanha"}
      className="h-auto w-full rounded-xl"
    />
  );
}

export default async function CampanhaPage() {
  const dados = await getDadosPaginaCampanhaAdulto();
  if (!dados) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <TelemetriaPaginaCampanha superficie="campanha" />
      <PaginaCampanhaAdulto
        dados={dados.vm}
        hrefVoltar="/"
        visual3dPadrao={dados.estudio3d ? undefined : visualEstatico("padrao")}
        visual3dCompleto={dados.estudio3d ? undefined : visualEstatico("completo")}
      />
    </main>
  );
}
