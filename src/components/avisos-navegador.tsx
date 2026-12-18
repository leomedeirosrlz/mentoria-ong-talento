"use client";

import { useEffect, useState } from "react";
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
  negada: "Avisos bloqueados neste navegador. Libere nas configurações do site para ativar.",
  inscrita: "Avisos neste navegador ativos.",
  disponivel: "Receba avisos neste navegador mesmo com o app fechado.",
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
