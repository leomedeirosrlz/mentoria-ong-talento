"use client";

import { trackProduto } from "@/components/produto-telemetry";
import type { AcaoProduto } from "@/lib/produto-eventos";

/** Telemetria de campanha com supressão de defesa em profundidade: sessão
 *  de jovem nunca emite `campanha_*` do cliente. O enforcement real está no
 *  SQL (C05), que descarta qualquer beacon de mentorado mesmo forçado —
 *  aqui é só o filtro de cliente pedido pela spec. O shell do jovem vive
 *  inteiro sob /jovem e o layout redireciona qualquer outro papel. */
export function trackCampanha(
  acao: AcaoProduto,
  meta?: Record<string, unknown>,
  superficie?: string
) {
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/jovem")) {
    return;
  }
  trackProduto(acao, meta, superficie);
}
