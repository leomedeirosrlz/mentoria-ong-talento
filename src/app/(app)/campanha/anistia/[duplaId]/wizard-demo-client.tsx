"use client";

import { useState } from "react";
import { toast } from "sonner";
import { WizardRegularizacao } from "@/components/campanha";
import type {
  EstadoEnvioWizard,
  PassoElegivelRegularizacao,
  PayloadRegularizacao,
} from "@/components/campanha/shared/tipos";

/** Casca cliente do wizard na demo interativa: percorre o fluxo inteiro e
 *  simula o envio sem tocar em server action — nada é gravado, como no
 *  restante da demo. */
export function WizardRegularizacaoDemo(props: {
  duplaId: string;
  duplaRotulo: string;
  turmaNome: string;
  passos: readonly PassoElegivelRegularizacao[];
  dataInicioCampanha: string;
}) {
  const [estadoEnvio, setEstadoEnvio] = useState<EstadoEnvioWizard>({ status: "ocioso" });

  function confirmar(payload: PayloadRegularizacao) {
    const passosTxt = payload.numerosSelecionados.join(", ");
    setEstadoEnvio({
      status: "sucesso",
      mensagem: `Envio simulado para os passos ${passosTxt}. Modo demonstração — nada foi gravado.`,
    });
    toast.success("Envio simulado. Nada foi gravado de verdade.");
  }

  return (
    <WizardRegularizacao
      duplaId={props.duplaId}
      duplaRotulo={props.duplaRotulo}
      turmaNome={props.turmaNome}
      passos={props.passos}
      dataInicioCampanha={props.dataInicioCampanha}
      onConfirmar={confirmar}
      onCancelarHref="/campanha"
      estadoEnvio={estadoEnvio}
    />
  );
}
