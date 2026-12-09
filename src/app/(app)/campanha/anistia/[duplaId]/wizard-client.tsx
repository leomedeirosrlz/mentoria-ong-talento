"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WizardRegularizacao } from "@/components/campanha";
import type {
  EstadoEnvioWizard,
  PassoElegivelRegularizacao,
  PayloadRegularizacao,
} from "@/components/campanha/shared/tipos";
import { registrarRegularizacaoCampanha } from "@/lib/actions-campanha";
import type { BloqueioAnulacaoWizard } from "@/lib/dados-campanha";

/** Casca cliente do wizard: a action valida formato e a RPC recalcula no
 *  servidor os números cobertos — a seleção da tela é só intenção de UX. */
export function WizardRegularizacaoCliente(props: {
  duplaId: string;
  duplaRotulo: string;
  turmaNome: string;
  passos: readonly PassoElegivelRegularizacao[];
  dataInicioCampanha: string;
  bloqueadoPorAnulacao: BloqueioAnulacaoWizard | boolean | null;
}) {
  const router = useRouter();
  const [estadoEnvio, setEstadoEnvio] = useState<EstadoEnvioWizard>({ status: "ocioso" });

  async function confirmar(payload: PayloadRegularizacao) {
    setEstadoEnvio({ status: "enviando" });
    const resultado = await registrarRegularizacaoCampanha(payload);
    if ("error" in resultado) {
      setEstadoEnvio({ status: "erro", mensagem: resultado.error ?? "Não foi possível enviar a regularização." });
      return;
    }
    setEstadoEnvio({
      status: "sucesso",
      mensagem: "Período regularizado. Os passos cobertos já contam como resolvidos na operação.",
    });
    router.refresh();
  }

  const bloqueioAnulacao =
    typeof props.bloqueadoPorAnulacao === "boolean"
      ? props.bloqueadoPorAnulacao
        ? {}
        : null
      : (props.bloqueadoPorAnulacao ?? null);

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
      bloqueadoPorAnulacao={bloqueioAnulacao}
    />
  );
}
