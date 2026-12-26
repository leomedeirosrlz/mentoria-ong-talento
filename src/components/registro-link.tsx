"use client";

import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback, type ComponentProps } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { hrefRegistrar } from "@/lib/ancora-registro";

/** Vive só enquanto a aba não recarrega: diz se o Voltar pode usar o
 *  histórico (mantém rolagem e filtros) sem sair do app. */
let saiuPeloApp = false;

/** Tela atual, com filtros e aba, pra pessoa voltar pra ela depois de registrar. */
function useTelaAtual() {
  const pathname = usePathname();
  const busca = useSearchParams()?.toString();
  return busca ? `${pathname}?${busca}` : (pathname ?? undefined);
}

/** Botão "Registrar" do mentor: sempre abre o formulário. */
export function LinkRegistrar({
  duplaId,
  encontroId,
  onClick,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { duplaId: string; encontroId: string }) {
  const tela = useTelaAtual();
  return (
    <Link
      {...props}
      href={hrefRegistrar(duplaId, encontroId, tela)}
      onClick={(e) => {
        saiuPeloApp = true;
        onClick?.(e);
      }}
    />
  );
}

/** O mesmo destino pra item de menu, que navega por código. */
export function useAbrirRegistro() {
  const router = useRouter();
  const tela = useTelaAtual();
  return useCallback(
    (duplaId: string, encontroId: string) => {
      saiuPeloApp = true;
      router.push(hrefRegistrar(duplaId, encontroId, tela));
    },
    [router, tela]
  );
}

/** "Voltar" da rota de registro. `document.referrer` não muda em navegação
 *  no cliente, então a origem vem explícita na URL (`de`). */
export function VoltarDoRegistro({ de, fallback }: { de: string | null; fallback: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (saiuPeloApp) router.back();
        else router.push(de ?? fallback);
      }}
      className="group inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0"
    >
      <ArrowLeft size={14} aria-hidden className="transition-transform group-hover:-translate-x-0.5" />
      Voltar
    </button>
  );
}
