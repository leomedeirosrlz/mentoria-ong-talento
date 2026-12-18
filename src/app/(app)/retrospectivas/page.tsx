import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import {
  lerFilaRetrospectivas,
  lerVersaoPublicadaDaEdicao,
} from "@/lib/retrospectiva-geracoes";
import { lerConfigEmailRetrospectiva } from "@/lib/retrospectiva-email-config";
import { EmailRetrospectivaToggle } from "@/components/retrospectiva/email-toggle";
import { FilaRevisaoRetrospectivas } from "@/components/retrospectiva/fila-revisao";
import { LoteDisparoRetrospectiva } from "@/components/retrospectiva/lote-disparo";
import type { ItemFilaRevisao } from "@/lib/retrospectiva-fila-progresso";

export const metadata: Metadata = { title: "Revisão de retrospectivas" };

function primeiroParam(valor: string | string[] | undefined): string | null {
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor) && typeof valor[0] === "string") return valor[0];
  return null;
}

/** Fila rápida de revisão da retrospectiva agregada (F15/C3): fila única
 *  mista de jovem e mentor, prévia fiel com o mesmo renderer da entrega,
 *  alertas do checklist do dry-run e ações por teclado. Exclusiva da
 *  coordenação — o layout do (app) já barra jovem, e aqui o papel fecha
 *  em coordenação porque a view do banco também só responde pra ela. */
export default async function RetrospectivasRevisaoPage({
  searchParams,
}: {
  searchParams?: Promise<{
    item?: string | string[];
    modo?: string | string[];
  }>;
} = {}) {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.role !== "coordenacao") redirect("/");

  const sp = searchParams ? await searchParams : {};
  const itemInicial = primeiroParam(sp.item);
  const modoInicial = primeiroParam(sp.modo) === "imersivo";

  const supabase = await createClient();
  const configEmail = await lerConfigEmailRetrospectiva(supabase);
  const emailLigado = configEmail.ok ? configEmail.enviarEmails : true;
  if (!configEmail.ok) {
    console.error("retrospectivas: configuração de e-mail indisponível");
  }

  const fila = await lerFilaRetrospectivas();
  // diff contra a publicada: para cada item com versão > 1 a página já
  // traz o retrato da publicada anterior — a fila não relê nada no client;
  // leitor_profile_id / edicao_key / fontes_hash não saem para a UI.
  const itens: ItemFilaRevisao[] = await Promise.all(
    fila.map(async (item) => {
      const publicada =
        item.versao > 1
          ? await lerVersaoPublicadaDaEdicao(
              item.leitor_profile_id,
              item.papel_leitura,
              item.edicao_key,
            )
          : null;
      return {
        id: item.id,
        papel_leitura: item.papel_leitura,
        versao: item.versao,
        montagem_cenas: item.montagem_cenas,
        estado: item.estado,
        motivo_rejeicao: item.motivo_rejeicao ?? null,
        conectorOmitido: Boolean(item.conectorOmitido),
        gerado_em: item.gerado_em,
        criado_em: item.criado_em,
        leitor_nome: item.leitor_nome,
        publicadaAnterior: publicada,
      };
    }),
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      <EmailRetrospectivaToggle ligadoInicial={emailLigado} />
      <LoteDisparoRetrospectiva />
      <FilaRevisaoRetrospectivas
        itens={itens}
        itemInicial={itemInicial}
        modoInicial={modoInicial}
      />
    </div>
  );
}
