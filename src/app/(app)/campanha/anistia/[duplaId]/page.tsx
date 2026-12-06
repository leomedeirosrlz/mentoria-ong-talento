import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDadosWizardRegularizacao } from "@/lib/dados-campanha";
import { demoRole } from "@/lib/demo/mode";
import {
  EXEMPLO_JANELA,
  EXEMPLO_PASSOS_REGULARIZACAO,
} from "@/components/campanha/shared/fixtures";
import { WizardRegularizacaoCliente } from "./wizard-client";
import { WizardRegularizacaoDemo } from "./wizard-demo-client";

export const metadata: Metadata = {
  title: "Regularizar o período",
};

export default async function AnistiaDuplaPage({
  params,
}: {
  params: Promise<{ duplaId: string }>;
}) {
  const { duplaId } = await params;
  // Demo interativa: o card e a página da campanha linkam o passo de
  // regularização com a dupla de exemplo — renderiza o wizard com fixtures
  // e envio simulado em vez de 404.
  const papelDemoAnistia = await demoRole();
  if (papelDemoAnistia) {
    if (papelDemoAnistia !== "mentor_dpp" || duplaId !== "dupla-exemplo-1") {
      notFound();
    }
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <WizardRegularizacaoDemo
          duplaId={duplaId}
          duplaRotulo="Ricardo e Matheus"
          turmaNome="Turma 1"
          passos={EXEMPLO_PASSOS_REGULARIZACAO}
          dataInicioCampanha={EXEMPLO_JANELA.inicio}
        />
      </main>
    );
  }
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
