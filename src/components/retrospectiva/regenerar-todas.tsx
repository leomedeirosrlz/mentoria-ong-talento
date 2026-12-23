"use client";

// "Regenerar todas": refaz a retrospectiva de cada leitor com o motor
// atual, numa confirmação só, com a versão nova forçada mesmo quando os
// fatos não mudaram. O servidor processa e SALVA leitor a leitor,
// transmitindo o progresso por SSE (stream) — nada de esperar um trecho
// inteiro: a barra anda a cada pessoa e o heartbeat segura as esperas
// longas da IA. "Parar" aborta a conexão e guarda o último cursor para
// continuar; se a conexão cair, o que já salvou fica salvo e o caminho
// é continuar do mesmo ponto (nunca loading infinito).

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

const ERRO_CONEXAO =
  "A conexão com o servidor caiu no meio. O que já foi gerado está salvo — continue daqui.";
const ERRO_SEM_FIM =
  "A conexão foi encerrada antes do fim. O que já foi gerado está salvo — continue daqui.";

interface ContadoresEvento {
  elegiveis: number;
  processados: number;
  versaoCriada: number;
  falhasMint: number;
  falhasCarga: number;
  falhasEscrita: number;
}

type EventoStream =
  | { tipo: "progresso" | "concluido" | "parado"; contadores: ContadoresEvento; cursorToken: string | null }
  | { tipo: "erro"; mensagem: string; cursorToken: string | null };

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
  const abortRef = useRef<AbortController | null>(null);
  const [parando, setParando] = useState(false);

  const rodando = fase === "rodando";

  async function rodar(inicio: string | null, base: Progresso) {
    setParando(false);
    setErro(null);
    setFase("rodando");
    const ctl = new AbortController();
    abortRef.current = ctl;
    let acumulado = base;
    let ultimoToken: string | null = inicio;
    let fim: "concluido" | "parado" | null = null;
    let falhaStream: string | null = null;
    try {
      const res = await fetch("/api/retrospectivas/regenerar-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cursorToken: inicio }),
        signal: ctl.signal,
      });
      const tipo = res.headers.get("content-type") ?? "";
      // Erro pré-stream (auth/gate/cursor) responde JSON — vira erro visível.
      if (!res.ok || !res.body || !tipo.includes("text/event-stream")) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        // redirect silencioso pro login = sessão caída (mesmo gesto do chat)
        const mensagem =
          res.redirected && res.ok
            ? "Sua sessão expirou. Entre de novo pelo login."
            : (data?.error ?? ERRO_CONEXAO);
        setErro(mensagem);
        setCursor(inicio);
        setFase("erro");
        router.refresh();
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let aberto = true;
      while (aberto) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let corte: number;
        while (aberto && (corte = buf.indexOf("\n\n")) !== -1) {
          const bloco = buf.slice(0, corte);
          buf = buf.slice(corte + 2);
          for (const linha of bloco.split("\n")) {
            if (!linha.startsWith("data:")) continue;
            let ev: EventoStream | null = null;
            try {
              ev = JSON.parse(linha.slice(5)) as EventoStream;
            } catch {
              continue; // comentário/linha não-JSON: ignora
            }
            if (!ev) continue;
            if (ev.tipo === "erro") {
              falhaStream = ev.mensagem;
              ultimoToken = ev.cursorToken;
              aberto = false;
              break;
            }
            const c = ev.contadores;
            acumulado = {
              elegiveis: c.elegiveis,
              processados: base.processados + c.processados,
              criadas: base.criadas + c.versaoCriada,
              falhas:
                base.falhas + c.falhasMint + c.falhasCarga + c.falhasEscrita,
            };
            ultimoToken = ev.cursorToken;
            setProgresso(acumulado);
            setCursor(ev.cursorToken);
            if (ev.tipo === "concluido") fim = "concluido";
            else if (ev.tipo === "parado") fim = "parado";
          }
        }
      }
    } catch {
      // Rede caiu ou o fetch foi abortado. Abort intencional (Parar) sai
      // limpo como "parado"; queda de conexão vira erro visível com
      // Continuar do último cursor recebido — nunca "rodando" eterno.
      if (!ctl.signal.aborted) {
        falhaStream = ERRO_CONEXAO;
      } else {
        fim = "parado";
      }
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setParando(false);
    }
    if (falhaStream) {
      setErro(falhaStream);
      setCursor(ultimoToken);
      setProgresso(acumulado);
      setFase("parado");
    } else if (fim === "concluido") {
      setCursor(null);
      setFase("concluido");
    } else if (fim === "parado") {
      setCursor(ultimoToken);
      setProgresso(acumulado);
      setFase("parado");
    } else {
      // Stream fechou sem evento final (servidor caiu no meio).
      setErro(ERRO_SEM_FIM);
      setCursor(ultimoToken);
      setProgresso(acumulado);
      setFase("parado");
    }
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
                setParando(true);
                abortRef.current?.abort();
              }}
            >
              <CircleNotch size={14} aria-hidden className="animate-spin" />
              {parando ? "Parando…" : "Parar"}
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
