"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// Painéis pesados da ficha da dupla — cada um vira chunk sob demanda:
// a negociação só aparece com pedido aberto, os três da aba Instrumentos
// só quando ela está ativa. SSR mantido. O `loading` dá a cada um a própria espera: sem ele
// a ficha inteira some enquanto o painel carrega.

export const SolicitacaoNegociacao = dynamic(
  () =>
    import("@/components/solicitacao-negociacao").then(
      (m) => m.SolicitacaoNegociacao
    ),
  { loading: () => <Skeleton className="h-40 w-full" /> }
);

export const InstrumentosDupla = dynamic(
  () => import("./instrumentos-dupla").then((m) => m.InstrumentosDupla),
  { loading: () => <Skeleton className="h-40 w-full" /> }
);

export const PdmDupla = dynamic(
  () => import("@/components/pdm-dupla").then((m) => m.PdmDupla),
  { loading: () => <Skeleton className="h-40 w-full" /> }
);

export const TerceirosDupla = dynamic(
  () => import("./terceiros-dupla").then((m) => m.TerceirosDupla),
  { loading: () => <Skeleton className="h-40 w-full" /> }
);
