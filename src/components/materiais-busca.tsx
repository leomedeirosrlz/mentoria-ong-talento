"use client";

import { useEffect, type ReactNode } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import type { Material } from "@/lib/types";
import { fuzzyMatch } from "@/lib/fuzzy";
import { useBuscaAntesDeHidratar } from "@/lib/use-busca-antes-de-hidratar";
import { trackProduto } from "@/components/produto-telemetry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListaMateriais, type LinhaOpcoes } from "@/components/biblioteca-lista";
import { numeroBuscado, ordenaMaterial } from "@/components/biblioteca-acervo";
import {
  guardarVolta,
  useLembrado,
  useVoltarAoLugar,
} from "@/components/materiais-volta";

const TIPO_TEXTO = {
  guia: "Guia",
  template: "Modelo",
  conteudo: "Conteúdo",
  link: "Link",
} as const;

/** A busca no topo de Materiais: com texto, responde no lugar do resto. */
export function BuscaMateriais({
  materiais,
  porEncontro,
  children,
  ...opcoes
}: LinhaOpcoes & {
  materiais: Material[];
  porEncontro?: Map<number, Material[]> | null;
  children: ReactNode;
}) {
  const [busca, setBusca] = useLembrado("busca", "");
  const refBusca = useBuscaAntesDeHidratar(setBusca);
  useVoltarAoLugar();
  const q = busca.trim();
  const rastrear = opcoes.rastrear ?? true;

  // 800 ms parado conta como uma busca; o texto nunca sai daqui
  useEffect(() => {
    if (!q || !rastrear) return;
    const t = setTimeout(() => trackProduto("busca", { len: q.length }), 800);
    return () => clearTimeout(t);
  }, [q, rastrear]);

  const numero = numeroBuscado(q);
  const doNumero = numero != null ? porEncontro?.get(numero) : undefined;
  let achados: Material[] = [];
  if (doNumero?.length) achados = doNumero;
  else if (q) {
    achados = materiais
      .map((m) => ({
        m,
        score: Math.max(
          ...[m.titulo, m.descricao, TIPO_TEXTO[m.tipo]].map((t) =>
            t ? (fuzzyMatch(q, t)?.score ?? 0) : 0
          )
        ),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || ordenaMaterial(a.m, b.m))
      .map((x) => x.m);
  }

  return (
    <div
      className="space-y-4"
      onClickCapture={(e) => {
        if ((e.target as Element).closest('a[href*="/materiais/documento/"]'))
          guardarVolta();
      }}
    >
      <label className="relative block sm:max-w-xl">
        <span className="sr-only">Buscar material de apoio</span>
        <MagnifyingGlass
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={refBusca}
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar ou nº do encontro"
          className="h-12 pl-10 md:pointer-fine:h-12 md:pointer-fine:pl-10 md:pointer-fine:text-base"
        />
      </label>
      {!q ? (
        children
      ) : (
        <section aria-label="Resultado da busca">
          {achados.length > 0 ? (
            <>
              <p role="status" className="text-xs text-muted-foreground">
                {doNumero?.length
                  ? `${numero}º encontro`
                  : `${achados.length} ${achados.length === 1 ? "material" : "materiais"}`}
              </p>
              <ListaMateriais
                itens={achados}
                marca={doNumero?.length ? undefined : q}
                comEncontro={!doNumero?.length}
                {...opcoes}
              />
            </>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <p>Nenhum material com “{q}”.</p>
              <Button variant="outline" className="mt-3" onClick={() => setBusca("")}>
                Limpar busca
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
