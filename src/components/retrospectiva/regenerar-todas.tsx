"use client";

// "Regenerar todas": refaz a retrospectiva de cada leitor com o motor
// atual, numa confirmação só. Por baixo é o mesmo lote da fila, em
// trechos, com a versão nova forçada mesmo quando os fatos não mudaram.
// A tela encadeia os trechos sozinha e mostra o progresso; "Parar" espera
// o trecho em curso terminar e guarda o ponto para continuar depois.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowsClockwise, CircleNotch } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { rodarChunkLoteRetrospectiva } from "@/lib/actions-retrospectiva-fila";
import { cn } from "@/lib/utils";

type Fase = "confirmar" | "rodando" | "parado" | "concluido" | "erro";

interface Progresso {
  elegiveis: number;
  processados: number;
  criadas: number;
  falhas: number;
}

const SEM_PROGRESSO: Progresso = {
  elegiveis: 0,
  processados: 0,
  criadas: 0,
  falhas: 0,
};

// Trecho de 1 leitor de propósito: o lote roda em sequência e, com o
// resumo das notas ligado, cada mentor pode levar até o teto da IA
// (60s). Um trecho grande passa muito do timeout da conexão antes de
// responder — e a resposta nunca chega para a tela sair do "rodando".
// Com 1 por vez, cada resposta volta bem antes de qualquer timeout e
// o progresso anda a cada leitor.
const LIMITE_TRECHO_REGENERAR = 1;

const ERRO_CONEXAO =
  "A conexão com o servidor caiu no meio de um trecho. O que já foi gerado está salvo — continue daqui.";
const ERRO_SEM_AVANCO =
  "O lote não avançou neste trecho. Feche e tente de novo; o que já foi gerado está salvo.";
const ERRO_RESPOSTA_INESPERADA =
  "Resposta inesperada do servidor. Continue daqui — o que já foi gerado está salvo.";

export function RegenerarTodasRetrospectivas({
  desabilitado = false,
}: {
  desabilitado?: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [fase, setFase] = useState<Fase>("confirmar");
  const [progresso, setProgresso] = useState<Progresso>(SEM_PROGRESSO);
  const [cursor, setCursor] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pararRef = useRef(false);
  const [parando, setParando] = useState(false);

  const rodando = fase === "rodando";

  async function rodar(inicio: string | null, base: Progresso) {
    pararRef.current = false;
    setParando(false);
    setErro(null);
    setFase("rodando");
    let token = inicio;
    let acumulado = base;
    try {
      do {
        const r = await rodarChunkLoteRetrospectiva({
          modo: "persistir",
          confirmado: true,
          forcar: true,
          cursorToken: token,
          limite: LIMITE_TRECHO_REGENERAR,
        });
        if ("error" in r && r.error) {
          setErro(r.error);
          setCursor(token);
          setFase(acumulado.processados > 0 ? "parado" : "erro");
          router.refresh();
          return;
        }
        if (!("ok" in r) || !r.ok) {
          setErro(ERRO_RESPOSTA_INESPERADA);
          setCursor(token);
          setProgresso(acumulado);
          setFase("parado");
          router.refresh();
          return;
        }
        const c = r.resultado.contadores;
        const proximo = r.resultado.cursorToken;
        // Trava de término: cursor que não avança (mesmo token, ou
        // trecho sem processar nenhum leitor) repetiria o mesmo
        // trecho para sempre. Para com erro visível em vez disso.
        if (proximo && (proximo === token || c.processados === 0)) {
          setErro(ERRO_SEM_AVANCO);
          setCursor(token);
          setProgresso(acumulado);
          setFase(acumulado.processados > 0 ? "parado" : "erro");
          router.refresh();
          return;
        }
        acumulado = {
          elegiveis: c.elegiveis,
          processados: acumulado.processados + c.processados,
          criadas: acumulado.criadas + c.versaoCriada,
          falhas: acumulado.falhas + c.falhasMint + c.falhasCarga,
        };
        token = proximo;
        setProgresso(acumulado);
        setCursor(token);
      } while (token && !pararRef.current);
    } catch {
      // Timeout/rejeição da conexão (túnel, navegador, servidor): o
      // trecho pode ter terminado no servidor mesmo sem a resposta —
      // continuar do mesmo cursor é o caminho seguro (o lote é
      // idempotente por cursor/hash), e a tela nunca fica presa em
      // "rodando" sem erro nem saída.
      setErro(ERRO_CONEXAO);
      setCursor(token);
      setProgresso(acumulado);
      setFase("parado");
      router.refresh();
      return;
    }
    setFase(token ? "parado" : "concluido");
    router.refresh();
  }

  function abrirOuFechar(proximo: boolean) {
    if (rodando) return;
    setAberto(proximo);
    if (!proximo && (fase === "concluido" || fase === "erro")) {
      setFase("confirmar");
      setProgresso(SEM_PROGRESSO);
      setCursor(null);
      setErro(null);
    }
  }

  const total = progresso.elegiveis;
  const feitos = Math.min(progresso.processados, total || progresso.processados);

  return (
    <Dialog open={aberto} onOpenChange={abrirOuFechar}>
      <DialogTrigger
        disabled={desabilitado}
        className={cn(buttonVariants({ variant: "outline" }), "min-h-11 sm:min-h-9")}
      >
        <ArrowsClockwise size={16} aria-hidden />
        {fase === "parado" ? "Continuar regeneração" : "Regenerar todas"}
      </DialogTrigger>
      <DialogContent showCloseButton={!rodando}>
        <DialogHeader>
          <DialogTitle>
            {fase === "concluido"
              ? "Retrospectivas regeneradas"
              : "Regenerar todas as retrospectivas?"}
          </DialogTitle>
          {fase === "confirmar" && (
            <DialogDescription className="space-y-2">
              <span className="block">
                Cada jovem e cada mentor ganha uma versão nova em rascunho,
                montada com o motor atual, mesmo sem dado novo.
              </span>
              <span className="block">
                Rascunhos e versões já aprovadas voltam para revisão. As
                publicadas continuam no ar até você publicar a nova, e ninguém
                recebe e-mail de novo.
              </span>
              <span className="block">
                Com o resumo das notas ou o apelido por modelo ligados, cada
                edição chama o modelo uma vez.
              </span>
            </DialogDescription>
          )}
        </DialogHeader>

        {fase !== "confirmar" && (
          <div className="space-y-2" aria-live="polite">
            <div
              role="progressbar"
              aria-label="Progresso da regeneração"
              aria-valuemin={0}
              aria-valuemax={total || 1}
              aria-valuenow={feitos}
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: total ? `${(feitos / total) * 100}%` : "0%" }}
              />
            </div>
            <p className="text-sm">
              {total
                ? `${feitos} de ${total} leitores`
                : "Preparando a lista de leitores…"}
              {progresso.processados > 0 &&
                ` · ${progresso.criadas} ${progresso.criadas === 1 ? "versão nova" : "versões novas"}`}
              {progresso.falhas > 0 &&
                ` · ${progresso.falhas} ${progresso.falhas === 1 ? "falha" : "falhas"}`}
            </p>
            {fase === "parado" && !erro && (
              <p className="text-sm text-muted-foreground">
                Parado. Dá pra continuar daqui nas próximas duas horas.
              </p>
            )}
            {fase === "concluido" && progresso.falhas > 0 && (
              <p className="text-sm text-muted-foreground">
                Quem falhou continua com a versão que já tinha.
              </p>
            )}
          </div>
        )}

        {erro && (
          <p role="alert" className="text-sm text-[var(--danger-text)]">
            {erro}
          </p>
        )}

        <DialogFooter>
          {fase === "confirmar" && (
            <>
              <Button variant="outline" onClick={() => abrirOuFechar(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void rodar(null, SEM_PROGRESSO)}>
                Regenerar todas
              </Button>
            </>
          )}
          {rodando && (
            <Button
              variant="outline"
              disabled={parando}
              onClick={() => {
                pararRef.current = true;
                setParando(true);
              }}
            >
              <CircleNotch size={14} aria-hidden className="animate-spin" />
              {parando ? "Parando no fim do trecho…" : "Parar"}
            </Button>
          )}
          {fase === "parado" && (
            <>
              <Button variant="outline" onClick={() => abrirOuFechar(false)}>
                Fechar
              </Button>
              <Button onClick={() => void rodar(cursor, progresso)}>
                Continuar
              </Button>
            </>
          )}
          {(fase === "concluido" || fase === "erro") && (
            <Button onClick={() => abrirOuFechar(false)}>Fechar</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
