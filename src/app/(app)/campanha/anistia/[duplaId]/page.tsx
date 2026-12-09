import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { getDadosWizardRegularizacao } from "@/lib/dados-campanha";
import { demoRole } from "@/lib/demo/mode";
import {
  EXEMPLO_JANELA,
  EXEMPLO_PASSOS_REGULARIZACAO,
} from "@/components/campanha/shared/fixtures";
import { WizardRegularizacaoCliente } from "./wizard-client";
import { WizardRegularizacaoDemo } from "./wizard-demo-client";

export const metadata: Metadata = {
  title: "Regularizar pendências",
};

function LinkVoltarCampanha() {
  return (
    <Link
      href="/campanha"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
    >
      <ArrowLeft size={14} aria-hidden />
      <span>Voltar para a campanha</span>
    </Link>
  );
}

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
      <main className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-5 pb-32 sm:px-6 sm:pb-8">
        <LinkVoltarCampanha />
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
    <main className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-5 pb-32 sm:px-6 sm:pb-8">
      <LinkVoltarCampanha />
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
