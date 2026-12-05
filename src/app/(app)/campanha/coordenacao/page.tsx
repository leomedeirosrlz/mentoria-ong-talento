import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PainelOperacionalCampanha } from "@/components/campanha-operacao/painel-operacional";
import {
  adicionar72h,
  type CampanhaResumoOperacional,
  type OpcaoRematchVM,
  type ParticipanteOperacionalVM,
  type RegularizacaoOperacionalVM,
} from "@/lib/campanha-operacional";
import { getMe } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Campanha" };

function erro(msg: string, error: unknown): never {
  console.error(msg, error);
  throw new Error(msg);
}

function nomeDe(p: { nome?: string | null; nome_social?: string | null } | undefined): string {
  return p?.nome_social || p?.nome || "Participante";
}

export default async function CampanhaCoordenacaoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await getMe();
  if (me?.role !== "coordenacao") redirect("/");
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: campanhasRaw, error: campanhasErro } = await supabase
    .from("campanhas")
    .select("id,inicio,fim,ativa,d0_em,entrega_liberada_em")
    .order("inicio", { ascending: false });
  if (campanhasErro) erro("Falha ao ler campanhas.", campanhasErro);
  const campanhas: CampanhaResumoOperacional[] = (campanhasRaw ?? []).map((c) => ({
    id: c.id,
    inicio: c.inicio,
    fim: c.fim,
    ativa: c.ativa,
    d0Em: c.d0_em,
    entregaLiberadaEm: c.entrega_liberada_em,
  }));
  if (campanhas.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Operação" title="Campanha" meta="Nenhuma campanha configurada." />
      </div>
    );
  }
  const param = typeof sp.campanha === "string" ? sp.campanha : null;
  const campanha = campanhas.find((c) => c.id === param) ??
    campanhas.find((c) => c.ativa) ?? campanhas[0]!;

  const [participantesR, entregasR, anistiasR, pontosR, previaR, profilesR, mentoradosR, duplasR] =
    await Promise.all([
      supabase.from("campanha_painel_coordenacao").select("*").eq("campanha_id", campanha.id),
      supabase.from("campanha_entregas_coordenacao").select("*").eq("campanha_id", campanha.id),
      supabase.from("campanha_anistias_coordenacao").select("*").eq("campanha_id", campanha.id).order("criado_em", { ascending: false }),
      supabase.from("campanha_pontos").select("profile_id,pontos").eq("campanha_id", campanha.id),
      supabase.rpc("campanha_entrega_previa_separacao", { p_campanha: campanha.id }),
      supabase.from("profiles").select("id,nome,nome_social"),
      supabase.from("mentorados").select("id,nome,nome_social,profile_id"),
      supabase.from("duplas").select("id,mentor_id,mentorado_id,remanejada_de,status"),
    ]);
  for (const [msg, r] of [
    ["Falha ao ler participantes.", participantesR],
    ["Falha ao ler entregas.", entregasR],
    ["Falha ao ler regularizações.", anistiasR],
    ["Falha ao ler pontos.", pontosR],
    ["Falha ao calcular prévia.", previaR],
    ["Falha ao ler pessoas.", profilesR],
    ["Falha ao ler mentorados.", mentoradosR],
    ["Falha ao ler duplas.", duplasR],
  ] as const) if (r.error) erro(msg, r.error);

  const nomes = new Map((profilesR.data ?? []).map((p) => [p.id, nomeDe(p)]));
  const mentorados = new Map((mentoradosR.data ?? []).map((m) => [m.id, m]));
  const entregas = new Map((entregasR.data ?? []).map((e) => [e.profile_id, e]));
  const previa = new Map((previaR.data ?? []).map((p: { profile_id: string; kit_previsto: string }) => [p.profile_id, p.kit_previsto]));
  const pontos = new Map<string, number>();
  for (const row of pontosR.data ?? []) {
    pontos.set(row.profile_id, (pontos.get(row.profile_id) ?? 0) + row.pontos);
  }
  const duplas = new Map((duplasR.data ?? []).map((d) => [d.id, d]));
  const rotuloDupla = (id: string | null | undefined) => {
    const d = id ? duplas.get(id) : null;
    if (!d) return "Dupla não identificada";
    const mentor = nomeDe((profilesR.data ?? []).find((p) => p.id === d.mentor_id));
    const jovem = nomeDe(mentorados.get(d.mentorado_id));
    return `${mentor} e ${jovem}`;
  };

  const participantes: ParticipanteOperacionalVM[] = (participantesR.data ?? [])
    .map((p) => {
      const e = entregas.get(p.profile_id);
      return {
        profileId: p.profile_id!,
        nome: nomes.get(p.profile_id!) ?? "Participante",
        trilha: p.trilha ?? "",
        s0: p.s0 ?? 0,
        pontos: pontos.get(p.profile_id!) ?? 0,
        kitPadraoEm: p.kit_padrao_em,
        kitCompletoEm: p.kit_completo_em,
        kitCompletoVia: p.kit_completo_via,
        pendenteDesde: p.kit_completo_pendente_desde,
        contestadoEm: p.kit_completo_contestado_em,
        contestacaoDesfecho: p.kit_completo_contestacao_desfecho,
        excecaoMotivo: p.excecao_motivo,
        kitPrevisto: (previa.get(p.profile_id!) as string | undefined) ?? null,
        entregaStatus: e?.status ?? "pendente",
        kitEntregue: e?.kit_entregue ?? null,
        entregueEm: e?.entregue_em ?? null,
        entregaObs: e?.obs ?? null,
        rebaixadoEm: e?.rebaixado_para_padrao_em ?? null,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const regularizacoes: RegularizacaoOperacionalVM[] = (anistiasR.data ?? []).map((a) => ({
    id: a.id!,
    participanteId: a.participante_id!,
    participanteNome: nomes.get(a.participante_id!) ?? "Participante",
    duplaId: a.dupla_id!,
    duplaRotulo: rotuloDupla(a.dupla_id),
    numeros: (a.numeros ?? []).map(Number),
    criadoEm: a.criado_em!,
    anuladaEm: a.anulada_em,
    resumo: a.resumo,
    combinado: a.combinado,
    prazo72hEm: adicionar72h(a.criado_em!),
  }));

  const rematches: OpcaoRematchVM[] = regularizacoes.flatMap((a) => {
    if (a.anuladaEm) return [];
    return (duplasR.data ?? [])
      .filter((d) => d.remanejada_de === a.duplaId)
      .map((d) => ({
        regularizacaoId: a.id,
        duplaOrigemId: a.duplaId,
        duplaOrigemRotulo: a.duplaRotulo,
        duplaSucessoraId: d.id,
        duplaSucessoraRotulo: rotuloDupla(d.id),
        numeros: a.numeros,
      }));
  });

  const contagens = { padrao: 0, completo: 0, total: 0 };
  for (const kit of previa.values()) {
    if (kit === "padrao") contagens.padrao += 1;
    if (kit === "completo") contagens.completo += 1;
    contagens.total += 1;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Operação"
        title="Campanha Deixa em dia"
        meta="Prévia, entregas, revisões, exceções e coberturas de rematch auditadas."
        actions={campanhas.length > 1 ? (
          <nav className="flex flex-wrap gap-2" aria-label="Escolher campanha">
            {campanhas.map((c) => (
              <Link key={c.id} href={`/campanha/coordenacao?campanha=${encodeURIComponent(c.id)}`} className={c.id === campanha.id ? "font-semibold underline" : "text-muted-foreground underline"}>
                {c.inicio} a {c.fim}
              </Link>
            ))}
          </nav>
        ) : undefined}
      />
      <PainelOperacionalCampanha
        dados={{ campanha, campanhas, participantes, regularizacoes, rematches, previaContagens: contagens }}
      />
    </div>
  );
}
