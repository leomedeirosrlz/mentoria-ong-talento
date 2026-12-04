"use client";

import { ChatCircle } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatarDataCivilCurta } from "../shared/formatadores";
import type { SinalCuidadoVM } from "../shared/tipos";

const ROTULO_CATEGORIA_SINAL: Record<SinalCuidadoVM["categoria"], string> = {
  volume_alto: "Volume concentrado de passos",
  sem_registro_pos_d0: "Sem encontro registrado após início",
  pos_anulacao: "Acompanhamento após anulação",
  acompanhamento_dupla: "Acompanhamento com a dupla",
};

/** Lista de sinais de cuidado voltada para apoio 1:1 da coordenação, sem
 *  punição automática ou rótulos acusatórios (T039). */
export function AbaSinaisCuidado({
  sinais,
}: {
  sinais: readonly SinalCuidadoVM[];
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-xs text-[var(--info-text)]">
        <p className="max-w-[68ch] leading-relaxed">
          Sinais apoiam conversas 1:1 da coordenação. Nenhum sinal aplica penalidade automática.
        </p>
      </div>

      {sinais.length === 0 ? (
        <Card size="sm" className="p-6 text-center">
          <p className="text-sm font-medium text-foreground">
            Nenhum sinal de cuidado registrado até o momento.
          </p>
        </Card>
      ) : (
        <Card className="py-0">
          <ul className="divide-y divide-border/60">
            {sinais.map((s) => (
              <li key={s.id} className="space-y-2.5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {s.participanteNome}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {s.duplaRotulo} · {s.turmaNome} · {formatarDataCivilCurta(s.registradoEm)}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-muted-foreground">
                    {ROTULO_CATEGORIA_SINAL[s.categoria]}
                  </Badge>
                </div>

                <p className="max-w-[68ch] text-sm text-foreground">{s.descricao}</p>

                <div className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  <ChatCircle size={15} className="mt-0.5 shrink-0 text-foreground" aria-hidden />
                  <p className="max-w-[68ch]">
                    <span className="font-medium text-foreground">Sugestão de conversa: </span>
                    {s.sugestaoConversa}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
