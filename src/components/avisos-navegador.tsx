"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRinging, BellSlash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { demoAtivoClient } from "@/lib/demo/shared";
import { toast } from "@/lib/toast";
import {
  ativarPush,
  desativarPush,
  estadoPush,
  type EstadoPush,
} from "@/lib/push/cliente";

const TEXTO: Record<EstadoPush, string> = {
  "sem-suporte": "Este navegador não recebe avisos fora do app.",
  negada:
    "Avisos bloqueados neste navegador. Para liberar: toque no ícone de sino cortado na barra de endereços, escolha Notificações e depois Permitir. Em seguida, volte aqui.",
  inscrita: "Avisos neste navegador ativos.",
  disponivel:
    "Receba avisos neste navegador mesmo com o app fechado. Ao tocar em Ativar, o navegador pede permissão. Se nenhuma janela aparecer, toque no ícone de sino na barra de endereços e escolha Permitir.",
};

/** Opt-in do push de navegador, no rodapé do painel do sininho. Só pede
 *  permissão no clique em "Ativar"; sem suporte ou na demo não aparece. */
export function AvisosNavegador() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    // demo não tem profile real — não há onde guardar a inscrição
    if (demoAtivoClient()) return;
    void estadoPush().then((e) => {
      if (vivo) setEstado(e);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (estado == null || estado === "sem-suporte") return null;

  async function alternar() {
    setOcupado(true);
    try {
      setEstado(estado === "inscrita" ? await desativarPush() : await ativarPush());
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível mudar os avisos agora.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex items-center gap-3 border-t border-border px-4 py-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        {estado === "negada" ? <BellSlash size={14} aria-hidden /> : <BellRinging size={14} aria-hidden />}
      </span>
      <p role="status" className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
        {TEXTO[estado]}
      </p>
      {estado !== "negada" && (
        <Button
          type="button"
          variant={estado === "inscrita" ? "ghost" : "outline"}
          size="xs"
          disabled={ocupado}
          aria-busy={ocupado || undefined}
          onClick={() => void alternar()}
          className="shrink-0"
        >
          {estado === "inscrita" ? "Desativar" : "Ativar"}
        </Button>
      )}
    </div>
  );
}

// ---------- lembrete na entrada (soft prompt nosso) ----------

/** Prazo pra reinsinuar depois de um "Agora não" (ou de ter respondido). */
export const LEMBRETE_PUSH_PRAZO_MS = 30 * 24 * 60 * 60 * 1000;

function chaveLembrete(contaId?: string) {
  return `realiza:push-lembrete:${contaId || "local"}`;
}

/** Elegível = navegador disponível (sem inscrição e sem bloqueio) e sem
 *  resposta recente. Marca futura (relógio do aparelho) não reinsinua. */
export function lembretePushElegivel(
  estado: EstadoPush,
  dispensadoEm: number | null,
  agora = Date.now(),
) {
  if (estado !== "disponivel") return false;
  return dispensadoEm == null || agora - dispensadoEm >= LEMBRETE_PUSH_PRAZO_MS;
}

function lerDispensado(contaId?: string): number | null {
  try {
    const bruto = window.localStorage.getItem(chaveLembrete(contaId));
    const n = bruto ? Number(bruto) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function gravarDispensado(contaId?: string) {
  try {
    window.localStorage.setItem(chaveLembrete(contaId), String(Date.now()));
  } catch {
    // localStorage indisponível (modo privado etc.): o lembrete só não
    // ganha memória entre entradas — nunca quebra a tela por isso.
  }
}

/** Soft prompt NOSSO na entrada do app — não é popup nativo: o Chrome só
 *  mostra o pedido dele no clique em "Ativar avisos" (ativarPush, como no
 *  sino). Monta uma vez no NotificacoesProvider (shell autenticado dos
 *  dois lados), então login nunca vê e demo/sem-suporte ficam de fora pela
 *  mesma checagem do opt-in. `sinal` sobe quando chega notificação nova
 *  com o app aberto (poll do provider): recheca a elegibilidade em vez de
 *  empilhar polling novo. "Agora não"/Esc grava a marca por conta e só
 *  reinsinua após 30 dias; ativou ou dispensou o pedido nativo, encerra. */
export function LembretePushNavegador({
  contaId,
  sinal = 0,
}: {
  contaId?: string;
  sinal?: number;
}) {
  const [visivel, setVisivel] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const caixaRef = useRef<HTMLDivElement | null>(null);
  const sinalAnterior = useRef(sinal);

  const verificar = useCallback(() => {
    let vivo = true;
    void estadoPush().then((e) => {
      if (vivo && lembretePushElegivel(e, lerDispensado(contaId))) setVisivel(true);
    });
    return () => {
      vivo = false;
    };
  }, [contaId]);

  // entrada no app
  useEffect(() => {
    if (demoAtivoClient()) return;
    return verificar();
  }, [verificar]);

  // notificação nova com o app aberto (sinal do poll do provider)
  useEffect(() => {
    if (sinal <= sinalAnterior.current) return;
    sinalAnterior.current = sinal;
    if (demoAtivoClient()) return;
    return verificar();
  }, [sinal, verificar]);

  const dispensar = useCallback(() => {
    gravarDispensado(contaId);
    setVisivel(false);
  }, [contaId]);

  // Esc dispensa como "Agora não"; Tab cicla entre os botões do card.
  useEffect(() => {
    if (!visivel) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        dispensar();
        return;
      }
      if (e.key !== "Tab") return;
      const botoes = [
        ...(caixaRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
      ];
      if (!botoes.length) return;
      const primeiro = botoes[0];
      const ultimo = botoes[botoes.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [visivel, dispensar]);

  async function ativar() {
    setOcupado(true);
    try {
      const resultado = await ativarPush();
      // Respondeu (ativou ou dispensou o pedido nativo): encerra e ganha a
      // mesma marca do "Agora não" pra não reinsinuar ao desinscrever logo
      // depois. Negada/sem-suporte já ficam inelegíveis pelo estado.
      if (resultado === "inscrita" || resultado === "disponivel") gravarDispensado(contaId);
      setVisivel(false);
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível ativar os avisos agora.");
    } finally {
      setOcupado(false);
    }
  }

  if (!visivel) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div
        ref={caixaRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lembrete-push-titulo"
        aria-describedby="lembrete-push-corpo"
        className="w-full max-w-sm rounded-xl bg-background p-5 text-foreground shadow-lg"
      >
        <h2 id="lembrete-push-titulo" className="text-base font-semibold">
          Receber avisos fora do app?
        </h2>
        <p id="lembrete-push-corpo" className="mt-2 text-sm leading-snug text-muted-foreground">
          Ao tocar em Ativar avisos, o navegador pede permissão. Se nenhuma janela aparecer, toque
          no ícone de sino na barra de endereços e escolha Permitir.
        </p>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" autoFocus disabled={ocupado} onClick={() => dispensar()}>
            Agora não
          </Button>
          <Button
            type="button"
            disabled={ocupado}
            aria-busy={ocupado || undefined}
            onClick={() => void ativar()}
          >
            Ativar avisos
          </Button>
        </div>
      </div>
    </div>
  );
}
