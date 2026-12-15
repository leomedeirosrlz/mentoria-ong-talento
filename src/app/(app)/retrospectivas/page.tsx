import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/queries";
import {
  lerFilaRetrospectivas,
  lerVersaoPublicadaDaEdicao,
} from "@/lib/retrospectiva-geracoes";
import { FilaRevisaoRetrospectivas } from "@/components/retrospectiva/fila-revisao";
import { LoteDisparoRetrospectiva } from "@/components/retrospectiva/lote-disparo";

export const metadata: Metadata = { title: "Revisão de retrospectivas" };

/** Fila rápida de revisão da retrospectiva agregada (F15/C3): fila única
 *  mista de jovem e mentor, prévia fiel com o mesmo renderer da entrega,
 *  alertas do checklist do dry-run e ações por teclado. Exclusiva da
 *  coordenação — o layout do (app) já barra jovem, e aqui o papel fecha
 *  em coordenação porque a view do banco também só responde pra ela. */
export default async function RetrospectivasRevisaoPage() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.role !== "coordenacao") redirect("/");

  const fila = await lerFilaRetrospectivas();
  // diff contra a publicada: para cada item com versão > 1 a página já
  // traz o retrato da publicada anterior — a fila não relê nada no client
  const itens = await Promise.all(
    fila.map(async (item) => {
      const publicada =
        item.versao > 1
          ? await lerVersaoPublicadaDaEdicao(
              item.leitor_profile_id,
              item.papel_leitura,
              item.edicao_key,
            )
          : null;
      return { ...item, publicadaAnterior: publicada };
    }),
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      <LoteDisparoRetrospectiva />
      <FilaRevisaoRetrospectivas itens={itens} />
    </div>
  );
}
