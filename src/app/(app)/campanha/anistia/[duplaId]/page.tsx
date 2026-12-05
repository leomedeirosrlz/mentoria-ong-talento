import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDadosWizardRegularizacao } from "@/lib/dados-campanha";
import { WizardRegularizacaoCliente } from "./wizard-client";

export const metadata: Metadata = {
  title: "Regularizar o período",
};

export default async function AnistiaDuplaPage({
  params,
}: {
  params: Promise<{ duplaId: string }>;
}) {
  const { duplaId } = await params;
  const dados = await getDadosWizardRegularizacao(duplaId);
  if (!dados) notFound();
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <WizardRegularizacaoCliente
        duplaId={dados.duplaId}
        duplaRotulo={dados.duplaRotulo}
        turmaNome={dados.turmaNome}
        passos={dados.passos}
        dataInicioCampanha={dados.dataInicioCampanha}
        bloqueadoPorAnulacao={dados.bloqueadoPorAnulacao}
      />
    </main>
  );
}
