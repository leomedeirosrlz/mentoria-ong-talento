"use client";

// Gatilho do lote F16 dentro da fila: um chunk por clique, dry-run livre
// e "Gerar rascunhos" separado, com confirmação explícita por trecho.
// O cursor viaja opaco (assinado no servidor) — nada de id de leitor na
// tela; aqui só contadores e quantos faltam.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, Play } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { rodarChunkLoteRetrospectiva } from "@/lib/actions-retrospectiva-fila";
import { RegenerarTodasRetrospectivas } from "./regenerar-todas";
import type { ContadoresChunkRetrospectiva } from "@/lib/jobs-retrospectiva";

type Modo = "dry-run" | "persistir";

interface EstadoModo {
  cursorToken: string | null;
  processados: number;
  ultimo: ContadoresChunkRetrospectiva | null;
}

const ESTADO_INICIAL: EstadoModo = {
  cursorToken: null,
  processados: 0,
  ultimo: null,
};

export function LoteDisparoRetrospectiva() {
  const router = useRouter();
  const [estados, setEstados] = useState<Record<Modo, EstadoModo>>({
    "dry-run": ESTADO_INICIAL,
    persistir: ESTADO_INICIAL,
  });
  const [confirmado, setConfirmado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function disparar(modo: Modo) {
    const estado = estados[modo];
    setErro(null);
    iniciar(async () => {
      const resultado = await rodarChunkLoteRetrospectiva({
        modo,
        confirmado: modo === "persistir" ? confirmado : undefined,
        cursorToken: estado.cursorToken,
      });
      if ("error" in resultado && resultado.error) {
        setErro(resultado.error);
        return;
      }
      if (!("ok" in resultado) || !resultado.ok) return;
      const { contadores, cursorToken } = resultado.resultado;
      setEstados((atual) => ({
        ...atual,
        [modo]: {
          cursorToken,
          processados: atual[modo].processados + contadores.processados,
          ultimo: contadores,
        },
      }));
      if (modo === "persistir") {
        setConfirmado(false);
        router.refresh();
      }
    });
  }

  function faltam(modo: Modo): number | null {
    const estado = estados[modo];
    if (!estado.ultimo) return null;
    return Math.max(0, estado.ultimo.elegiveis - estado.processados);
  }

  function bloco(modo: Modo, titulo: string, ajuda: string) {
    const estado = estados[modo];
    const restantes = faltam(modo);
    const c = estado.ultimo;
    return (
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold">{titulo}</p>
        <p className="mt-1 text-xs text-muted-foreground">{ajuda}</p>
        {c && (
          <p className="mt-2 text-sm text-muted-foreground">
            Último trecho: {c.processados} processados · {c.comCarga} com
            carga · {c.falhasMint + c.falhasCarga} falhas isoladas ·{" "}
            {c.versaoCriada} versão(ões) criada(s) · {c.semAlteracao} sem
            alteração
            {restantes != null && (
              <>
                {" "}
                ·{" "}
                {restantes > 0
                  ? `faltam ${restantes} de ${c.elegiveis}`
                  : "lote concluído"}
              </>
            )}
          </p>
        )}
      </div>
    );
  }

  const dry = estados["dry-run"];
  const pers = estados.persistir;

  return (
    <section aria-label="Lote de retrospectivas" className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pendente}
          onClick={() => disparar("dry-run")}
        >
          <Play size={16} className="mr-1.5" />
          {dry.cursorToken
            ? `Continuar dry-run${faltam("dry-run") != null ? ` (${faltam("dry-run")} restantes)` : ""}`
            : "Rodar lote dry-run"}
        </Button>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox
            checked={confirmado}
            onCheckedChange={(v) => setConfirmado(v)}
            disabled={pendente}
            aria-label="Confirmo gerar os rascunhos deste trecho"
          />
          Confirmo gerar os rascunhos deste trecho
        </label>
        <Button
          type="button"
          disabled={pendente || !confirmado}
          onClick={() => disparar("persistir")}
        >
          <CheckCircle size={16} className="mr-1.5" />
          {pers.cursorToken
            ? `Continuar gerando${faltam("persistir") != null ? ` (${faltam("persistir")} restantes)` : ""}`
            : "Gerar rascunhos"}
        </Button>
        <RegenerarTodasRetrospectivas desabilitado={pendente} />
      </div>
      {erro && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erro}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {bloco(
          "dry-run",
          "Dry-run",
          "Um trecho por vez, sem escrever nada — só confere as cargas.",
        )}
        {bloco(
          "persistir",
          "Gerar rascunhos",
          "Um trecho por vez na fila de revisão. Repetir o trecho é seguro: o que não mudou não duplica.",
        )}
      </div>
    </section>
  );
}
