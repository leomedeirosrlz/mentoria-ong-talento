import { CaretDown } from "@phosphor-icons/react/dist/ssr";
import { Collapsible } from "@base-ui/react/collapsible";
import { diffDias } from "@/lib/ciclo";
import { dia } from "@/lib/relatorios/csv-core";
import type { ItemAssinatura } from "@/lib/relatorios/dados";
import { Placar } from "@/components/ui/placar";
import { Barras } from "./barras";
import {
  COLAPSIVEL_PANEL,
  RelatorioLinha,
  RelatorioLista,
  RelatorioSecaoTopo,
  RelatorioTabela,
} from "./relatorio-secao";

// Seção "Assinaturas" (REALIZA-389): o resumo responde "quantas pendências,
// quantas já expiraram e onde se concentram"; a fila leva à ficha da pessoa
// (onde a reemissão do link mora). A tabela do export fica embaixo,
// colapsada — as mesmas linhas que o CSV baixa.

export function SecaoAssinaturas({
  itens,
  csvHref,
  hoje,
}: {
  itens: ItemAssinatura[];
  csvHref: string;
  hoje: Date;
}) {
  const hojeDia = hoje.toISOString().slice(0, 10);
  const expiradas = itens.filter((i) => i.status === "expirado").length;
  const pendentes = itens.length - expiradas;
  const maisAntigoDias = itens.length
    ? Math.max(
        ...itens.map((i) =>
          diffDias(hojeDia, i.linha.emitido_em.slice(0, 10))
        )
      )
    : null;
  const porDocumento = new Map<string, number>();
  for (const i of itens) {
    const doc = i.linha.documento || "Documento";
    porDocumento.set(doc, (porDocumento.get(doc) ?? 0) + 1);
  }
  const docs = [...porDocumento.entries()].sort((a, b) => b[1] - a[1]);

  // a fila: expirado primeiro (reemissão), depois o mais antigo
  const fila = [...itens].sort(
    (a, b) =>
      (a.status === "expirado" ? 0 : 1) - (b.status === "expirado" ? 0 : 1) ||
      a.linha.emitido_em.localeCompare(b.linha.emitido_em)
  );

  return (
    <section className="space-y-4">
      <RelatorioSecaoTopo
        titulo="Assinaturas pendentes"
        descricao="Documento emitido × pessoa sem assinado_em: inclui os links expirados que ainda contam como pendência. A reemissão mora na ficha da pessoa."
        csvHref={csvHref}
      />

      {itens.length === 0 ? (
        <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground shadow-[var(--shadow-border)]">
          Nenhuma assinatura pendente com esses filtros.
        </p>
      ) : (
        <>
          <Placar
            rotulo="Assinaturas pendentes"
            itens={[
              { id: "pendentes", n: pendentes, rotulo: "pendentes", href: "#fila" },
              { id: "expiradas", n: expiradas, rotulo: "expiradas", tom: "atencao", href: "#fila" },
              { id: "espera", n: maisAntigoDias ?? 0, rotulo: "dias a mais antiga" },
            ]}
          />

          <Barras
            titulo={
              docs.length > 1 && docs[0][1] > docs[1][1]
                ? `${docs[0][0]} é o que mais falta`
                : "Pendências por documento"
            }
            itens={docs.map(([rotulo, n]) => ({ rotulo, n }))}
          />

          {/* a fila por pessoa */}
          <div id="fila" className="scroll-mt-4">
            <h3 className="mb-2 text-lg font-semibold tracking-tight">
              A cobrar ({fila.length})
            </h3>
            <RelatorioLista>
              {fila.map((item, i) => (
                <li key={`${item.pessoaId}:${item.linha.documento}`}>
                  <RelatorioLinha
                    i={i}
                    situacao={
                      item.status === "expirado"
                        ? { rotulo: "Expirado", tom: "atencao" }
                        : { rotulo: "Pendente", tom: "neutro" }
                    }
                    titulo={item.linha.nome || "Sem nome"}
                    meta={`${item.linha.papel} · emitido ${dia(item.linha.emitido_em)}`}
                    detalhe={
                      item.status === "expirado"
                        ? `${item.linha.documento} · link expirou ${dia(item.linha.expira_em)}; reemitir na ficha`
                        : `${item.linha.documento} · expira ${dia(item.linha.expira_em)}`
                    }
                    href={
                      item.pessoaId ? `/pessoas/${item.pessoaId}` : undefined
                    }
                    hrefLabel={`Ver ficha de ${item.linha.nome}`}
                  />
                </li>
              ))}
            </RelatorioLista>
          </div>
        </>
      )}

      {/* a tabela do export, colapsada */}
      <Collapsible.Root>
        <Collapsible.Trigger className="group flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-lg py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Prévia do export ({itens.length}{" "}
          {itens.length === 1 ? "linha" : "linhas"})
          <CaretDown
            size={14}
            aria-hidden
            className="transition-transform group-data-[panel-open]:rotate-180"
          />
        </Collapsible.Trigger>
        <Collapsible.Panel hiddenUntilFound className={COLAPSIVEL_PANEL}>
          <RelatorioTabela
            colunas={[
              "Nome",
              "Papel",
              "Documento",
              "Status",
              "Emitido em",
              "Expira em",
            ]}
            linhas={itens.map((i) => [
              i.linha.nome,
              i.linha.papel,
              i.linha.documento,
              i.linha.status,
              dia(i.linha.emitido_em) || "—",
              dia(i.linha.expira_em) || "—",
            ])}
          />
        </Collapsible.Panel>
      </Collapsible.Root>
    </section>
  );
}
