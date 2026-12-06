import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaCampanhaAdulto } from "@/components/campanha";
import { TelemetriaPaginaCampanha } from "@/components/campanha/shared/telemetria-pagina";
import { getDadosPaginaCampanhaAdulto } from "@/lib/dados-campanha";
import { demoRole } from "@/lib/demo/mode";
import { EXEMPLO_PAGINA_ADULTO } from "@/components/campanha/shared/fixtures";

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
  // Demo interativa: a campanha real não está ativa, então a página renderiza
  // os fixtures da vitrine — o clique do banner da home nunca cai em 404.
  // O recorte é o da persona com dupla: especialista/supervisor/coordenação
  // não têm trilha de mentor com dupla e caem em 404, como na campanha real.
  const papelDemo = await demoRole();
  if (papelDemo) {
    if (papelDemo !== "mentor_dpp") notFound();
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
        <PaginaCampanhaAdulto
          dados={EXEMPLO_PAGINA_ADULTO}
          hrefVoltar="/"
          visual3dPadrao={visualEstatico("padrao")}
          visual3dCompleto={visualEstatico("completo")}
        />
      </main>
    );
  }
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
