"use client";

import { useState } from "react";
import { XCircle } from "@phosphor-icons/react";
import { cancelarSolicitacao } from "@/lib/actions-especialista";
import type { SolicitacaoEspecialista } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { SolicitacaoStatusChip } from "@/components/solicitacao-status-chip";
import { rotuloSlot, tempoRelativo } from "@/lib/ciclo";
import { pedidosAcionaveis } from "@/lib/solicitacoes-coord";

function corta(texto: string, max = 110): string {
  return texto.length > max ? `${texto.slice(0, max).trimEnd()}…` : texto;
}

/** O que o pedido conta em uma linha — a demanda do staff ou o motivo do
 *  pedido do jovem; os dois são null só no pedido de sessão seguinte (aí a
 *  dupla já formada é o contexto). */
function textoDo(s: SolicitacaoEspecialista): string | null {
  return s.demanda ?? s.motivo;
}

/** Card do dashboard da coordenação: pedidos de especialista que pedem
 *  atenção — os abertos/em negociação/expirados (todo pedido vai direto ao
 *  mural desde a 0158), com estado honesto e cancelamento. A lista chega por
 *  prop com o escopo da query; o contador da home vem do mesmo helper, então
 *  "N", os itens visíveis e o "e mais N" batem. Sem nada acionável o card não
 *  renderiza (empty state honesto). `className` recebe o placement do grid da
 *  home (rail, sob os avisos). */
export function SolicitacoesCoordCard({
  solicitacoes,
  className,
}: {
  solicitacoes: SolicitacaoEspecialista[];
  /** placement no grid da home — merge no <Card> raiz */
  className?: string;
}) {
  const [agoraMs] = useState(() => Date.now());
  const acionaveis = pedidosAcionaveis(solicitacoes);
  if (acionaveis.length === 0) return null;

  const visiveis = acionaveis.slice(0, 3);
  const restantes = acionaveis.length - visiveis.length;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Pedidos de especialista
          <Badge variant="secondary">{acionaveis.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {visiveis.length > 0 && (
          <ul className="divide-y divide-border/60">
            {visiveis.map((s) => {
              const texto = textoDo(s);
              return (
                <li
                  key={s.id}
                  className="py-3 first:pt-2 last:pb-0"
                >
                  <div className="space-y-0.5">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium">
                      {s.mentorado?.nome}
                      <SolicitacaoStatusChip solicitacao={s} />
                      {s.origem === "jovem" && (
                        <Badge variant="secondary">do jovem</Badge>
                      )}
                    </p>
                    {texto && (
                      <p className="text-sm text-muted-foreground">
                        {corta(texto)}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {s.solicitante?.nome ? `por ${s.solicitante.nome} · ` : ""}
                      {tempoRelativo(s.created_at, agoraMs)}
                      {s.especialista_desejado_id
                        ? ` · para ${s.desejado?.nome ?? "especialista"}`
                        : ""}
                      {s.slot_proposto
                        ? ` · ${rotuloSlot(s.slot_proposto)}`
                        : ""}
                    </p>
                  </div>
                  <ConfirmDeleteButton
                    titulo="Cancelar pedido?"
                    descricao={`O pedido${s.mentorado?.nome ? ` de ${s.mentorado.nome}` : ""} sai da lista dos especialistas e quem pediu é avisado. Não dá para reabrir.`}
                    acao="Cancelar pedido"
                    sucesso="Pedido cancelado."
                    onConfirm={() => cancelarSolicitacao(s.id)}
                    trigger={
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-2.5 mt-1 min-h-11 text-muted-foreground md:pointer-fine:min-h-8"
                      >
                        <XCircle size={15} />
                        Cancelar pedido
                      </Button>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
        {restantes > 0 && (
          <p className="pt-3 text-xs text-muted-foreground">
            e mais {restantes} {restantes === 1 ? "pedido" : "pedidos"}…
          </p>
        )}
      </CardContent>
    </Card>
  );
}
