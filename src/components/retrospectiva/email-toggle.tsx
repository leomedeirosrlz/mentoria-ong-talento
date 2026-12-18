"use client";

// Chave da fila de revisão para o e-mail "Sua retrospectiva está pronta".
// O estado é otimista e volta ao valor anterior se a action recusar; quem
// grava de verdade é a server action (policy de coordenação na 0259).

import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { definirEnvioEmailRetrospectiva } from "@/lib/actions-retrospectiva-fila";

export function EmailRetrospectivaToggle({
  ligadoInicial,
}: {
  ligadoInicial: boolean;
}) {
  const [ligado, setLigado] = useState(ligadoInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function alternar(proximo: boolean) {
    if (pendente) return;
    setErro(null);
    setLigado(proximo);
    iniciar(async () => {
      const resultado = await definirEnvioEmailRetrospectiva(proximo);
      if ("error" in resultado && resultado.error) {
        setLigado(!proximo);
        setErro(resultado.error);
      }
    });
  }

  return (
    <section
      aria-label="E-mail de retrospectiva pronta"
      className="mb-4 rounded-2xl border border-border bg-card p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold">E-mail de retrospectiva pronta</p>
          <p className="text-xs text-muted-foreground">
            Quando ligado, a primeira publicação de cada retrospectiva avisa a
            pessoa por e-mail. Desligar impede novos envios; as publicações
            continuam normais.
          </p>
        </div>
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 text-sm font-medium">
          <Switch
            checked={ligado}
            onCheckedChange={(valor) => alternar(Boolean(valor))}
            disabled={pendente}
            aria-label="Enviar e-mail de retrospectiva pronta"
          />
          <span
            aria-live="polite"
            className={ligado ? "text-foreground" : "text-muted-foreground"}
          >
            {pendente ? "Salvando…" : ligado ? "Ligado" : "Desligado"}
          </span>
        </label>
      </div>
      {erro && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {erro}
        </p>
      )}
    </section>
  );
}
