import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PainelOperacionalCampanha } from "@/components/campanha-operacao/painel-operacional";
import {
  adicionar72h,
  agruparCoberturasVivas,
  type CampanhaResumoOperacional,
  type CoberturaRematchLinha,
  type OpcaoRematchVM,
  type ParticipanteOperacionalVM,
  type ParticipanteRegularizacaoVM,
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
        contestadoPorId: p.kit_completo_contestado_por,
        contestadoMotivo: p.kit_completo_contestado_motivo,
        contestacaoDesfecho: p.kit_completo_contestacao_desfecho,
        desfechoEm: p.kit_completo_contestacao_desfecho_em,
        desfechoPorId: p.kit_completo_contestacao_desfecho_por,
        desfechoMotivo: p.kit_completo_contestacao_desfecho_motivo,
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

  // A contestação é por participante e a janela de 72h abre para mentor e
  // jovem da dupla: o painel precisa enxergar e mirar os dois lados, não só
  // o mentor gravado em anistias.participante_id.
  const porProfile = new Map(participantes.map((p) => [p.profileId, p]));
  const participanteDupla = (
    duplaId: string,
    papel: "mentor" | "jovem",
  ): ParticipanteRegularizacaoVM | null => {
    const d = duplas.get(duplaId);
    if (!d) return null;
    const profileId = papel === "mentor"
      ? d.mentor_id
      : mentorados.get(d.mentorado_id)?.profile_id ?? null;
    if (!profileId) return null;
    const campanhaRow = porProfile.get(profileId);
    return {
      profileId,
      nome: papel === "mentor"
        ? nomes.get(profileId) ?? "Mentor(a)"
        : nomeDe(mentorados.get(d.mentorado_id)),
      papel,
      emCampanha: campanhaRow != null,
      pendenteDesde: campanhaRow?.pendenteDesde ?? null,
      kitCompletoEm: campanhaRow?.kitCompletoEm ?? null,
      contestadoEm: campanhaRow?.contestadoEm ?? null,
      contestadoPorNome: campanhaRow?.contestadoPorId
        ? nomes.get(campanhaRow.contestadoPorId) ?? "Coordenação" : null,
      contestadoMotivo: campanhaRow?.contestadoMotivo ?? null,
      contestacaoDesfecho: campanhaRow?.contestacaoDesfecho ?? null,
      desfechoEm: campanhaRow?.desfechoEm ?? null,
      desfechoPorNome: campanhaRow?.desfechoPorId
        ? nomes.get(campanhaRow.desfechoPorId) ?? "Coordenação" : null,
      desfechoMotivo: campanhaRow?.desfechoMotivo ?? null,
    };
  };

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
    participantesDupla: (["mentor", "jovem"] as const)
      .map((papel) => participanteDupla(a.dupla_id!, papel))
      .filter((x): x is ParticipanteRegularizacaoVM => x != null),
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

  // B2: leitura da view de coberturas. O contrato de colunas é o acordado na
  // revisão C4 e a view já existe no SQL desde a migration 0252, mas durante
  // a janela de deploy ela pode ainda não ter sido aplicada no ambiente ou o
  // schema cache do PostgREST pode não tê-la recarregado — PGRST205 vira
  // feature indisponível, qualquer outro erro derruba a tela como as demais
  // leituras. O client isolado com tipos locais evita depender do momento da
  // regeneração de database.types.
  type ClienteCoberturas = {
    from: (tabela: string) => {
      select: (colunas: string) => {
        eq: (coluna: string, valor: string) => Promise<{
          data: CoberturaRematchLinha[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };
  const coberturasCols = "id,campanha_id,origem_anistia_id,dupla_origem_id,dupla_id,numero,motivo,aprovado_por,aprovado_em,revogado_em,revogado_por,revogado_motivo";
  const coberturasR = await (supabase as unknown as ClienteCoberturas)
    .from("campanha_rematch_coberturas_coordenacao")
    .select(coberturasCols)
    .eq("campanha_id", campanha.id);
  const ausente = coberturasR.error != null
    && (coberturasR.error.code === "PGRST205"
      || (coberturasR.error.message ?? "").includes("schema cache"));
  if (coberturasR.error && !ausente) {
    erro("Falha ao ler coberturas de rematch.", coberturasR.error);
  }
  const coberturasDisponiveis = coberturasR.error == null;
  const coberturas = coberturasDisponiveis
    ? agruparCoberturasVivas(
        coberturasR.data ?? [],
        rotuloDupla,
        (id) => nomes.get(id) ?? "Coordenação",
      )
    : [];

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
        dados={{ campanha, campanhas, participantes, regularizacoes, rematches, coberturas, coberturasDisponiveis, previaContagens: contagens }}
      />
    </div>
  );
}
