import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChartBar } from "@phosphor-icons/react/dist/ssr";
import {
  getContatos,
  getCronogramas,
  getDocumentoTemplates,
  getMe,
  getRelatorioLinks,
  getTurmaInscricoesAguardando,
} from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { demoAtivo } from "@/lib/demo/mode";
import { demoDuplas, demoMentorados, demoPessoas } from "@/lib/demo/queries";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { turmaDaDupla } from "@/lib/turma";
import { RelatorioBuilder } from "./relatorio-builder";
import {
  filtroPapelDeParam,
  type FiltroPapel,
  type PessoaEquipe,
} from "@/lib/relatorios/filtro-papel";
import type { DuplaFonte, PessoaFonte } from "@/lib/relatorio";
import type { AppRole } from "@/lib/types";

export const metadata: Metadata = { title: "Relatórios" };

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await getMe();
  if (me?.role !== "coordenacao") redirect("/");

  const sp = await searchParams;
  const abaParam = typeof sp.aba === "string" ? sp.aba : undefined;
  // deep-links do hub antigo (?aba=X): as seções operacionais migraram pra
  // /relatorios/operacionais (REALIZA-375) e a grade virou a página — o
  // redirect preserva turma/cronograma do recorte em vez de 404
  if (abaParam) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k === "aba") continue;
      for (const item of Array.isArray(v) ? v : v != null ? [v] : []) {
        q.append(k, item);
      }
    }
    const resto = q.size ? `&${q}` : "";
    redirect(
      abaParam === "grade"
        ? `/relatorios${q.size ? `?${q}` : ""}`
        : `/relatorios/operacionais?aba=${encodeURIComponent(abaParam)}${resto}`
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Operação"
        title="Relatórios"
        meta="Grade livre por turma: filtre colunas, corrija cadastros e publique links públicos"
        actions={
          <Link
            href="/relatorios/operacionais"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ChartBar aria-hidden />
            Outros relatórios
          </Link>
        }
      />
      <GradeLivre
        turmaParam={typeof sp.turma === "string" ? sp.turma : undefined}
        papelInicial={filtroPapelDeParam(sp.papel)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Grade livre (REALIZA-201, promovida a página inteira na 375): builder,
// links públicos e seletores ficam exatamente como eram.
// ---------------------------------------------------------------------

async function GradeLivre({
  turmaParam,
  papelInicial,
}: {
  turmaParam?: string;
  papelInicial: FiltroPapel | null;
}) {
  let turmas: string[];
  let duplas: DuplaFonte[];
  let profs: PessoaFonte[];
  let mentorados: PessoaFonte[];
  // só alimenta os filtros por papel; a tabela padrão não usa
  let equipe: PessoaEquipe[];
  // fila "Sem dupla" de todas as turmas (turma_inscricoes) + os links
  // públicos (170) pro painel "Compartilhar" da toolbar do builder (201),
  // com os seletores dos recortes ciclo/assinaturas
  const [inscricoes, links, cronogramas, templates] = await Promise.all([
    getTurmaInscricoesAguardando(null),
    getRelatorioLinks(),
    getCronogramas(),
    getDocumentoTemplates(),
  ]);

  if (await demoAtivo()) {
    const dd = demoDuplas("coordenacao");
    turmas = [...new Set(dd.map((d) => d.turma))];
    duplas = dd.map((d) => ({
      id: d.id,
      turma: d.turma,
      mentor_id: d.mentor.id,
      mentorado_id: d.mentorado.id,
      supervisor_id: d.supervisor?.id ?? null,
      status: d.status,
      desfecho: d.desfecho,
      iniciada_em: d.iniciada_em,
      demanda: d.demanda,
      trilha: d.trilha,
    }));
    const pessoaFonte = (p: {
      id: string;
      user_id?: string | null;
      nome: string | null;
      nome_social?: string | null;
      email?: string | null;
      whatsapp?: string | null;
      cidade?: string | null;
      uf?: string | null;
      // papéis efetivos alimentam a régua da fila "Sem dupla" (REALIZA-383)
      role?: AppRole | null;
      papeis?: AppRole[];
    }): PessoaFonte => ({
      id: p.id,
      user_id: p.user_id ?? null,
      nome: p.nome,
      nome_social: p.nome_social ?? null,
      email: p.email ?? null,
      whatsapp: p.whatsapp ?? null,
      cidade: p.cidade ?? null,
      uf: p.uf ?? null,
      role: p.role ?? null,
      papeis: p.papeis ?? null,
    });
    profs = [
      ...dd.map((d) => pessoaFonte(d.mentor)),
      ...dd.filter((d) => d.supervisor).map((d) => pessoaFonte(d.supervisor!)),
    ];
    const ativos = demoPessoas("coordenacao").filter(
      (p) => p.ativo && p.role !== "mentorado"
    );
    equipe = ativos.map(({ id, role, papeis }) => ({ id, role, papeis }));
    const jaTem = new Set(profs.map((p) => p.id));
    profs.push(...ativos.filter((p) => !jaTem.has(p.id)).map(pessoaFonte));
    mentorados = dd.map((d) => ({
      id: d.mentorado.id,
      nome: d.mentorado.nome,
      nome_social: d.mentorado.nome_social ?? null,
      email: d.mentorado.email ?? null,
      whatsapp: d.mentorado.whatsapp ?? null,
      cidade: d.mentorado.cidade ?? null,
      uf: d.mentorado.uf ?? null,
    }));
    // pessoas da fila que não estão em dupla nenhuma não chegam pelos mapas
    // derivados de `duplas` — resolve no dataset demo completo (mesma
    // regra da query real, que lê as tabelas inteiras)
    if (inscricoes.length) {
      const todasProfs = new Map(demoPessoas("coordenacao").map((p) => [p.id, p]));
      const todasMents = new Map(demoMentorados("coordenacao").map((m) => [m.id, m]));
      const temProf = new Set(profs.map((p) => p.id));
      const temMent = new Set(mentorados.map((m) => m.id));
      for (const i of inscricoes) {
        if (i.papel_esperado === "mentor") {
          const p = todasProfs.get(i.profile_id);
          if (p && !temProf.has(p.id)) profs.push(pessoaFonte(p));
        } else {
          const m = todasMents.get(i.mentorado_id);
          if (m && !temMent.has(m.id)) mentorados.push(pessoaFonte(m));
        }
      }
    }
  } else {
    const supabase = await createClient();
    // profiles: grant por coluna da 0026 — email/whatsapp ficam de fora da
    // tabela (permission denied) e chegam pela view profiles_contato, que a
    // coordenação lê inteira. mentorados tem email/whatsapp no grant (0034).
    const [dRes, pRes, mRes, contatos] = await Promise.all([
      supabase
        .from("duplas")
        .select("id, turma, cronograma_id, mentor_id, mentorado_id, supervisor_id, status, desfecho, iniciada_em, demanda, trilha")
        .order("iniciada_em"),
      // user_id alimenta o gate do e-mail editável na grade (conta
      // vinculada → e-mail só muda pelo sync do auth, 0060); role ∪
      // profile_papeis alimentam a régua da fila "Sem dupla" (REALIZA-383 —
      // especialista sem papel DPP não aguarda par)
      supabase
        .from("profiles")
        .select("id, user_id, nome, nome_social, cidade, uf, role, ativo, profile_papeis(papel)"),
      supabase.from("mentorados").select("id, nome, nome_social, email, whatsapp, cidade, uf"),
      getContatos(),
    ]);
    if (dRes.error || pRes.error || mRes.error) {
      throw new Error(dRes.error?.message ?? pRes.error?.message ?? mRes.error?.message);
    }
    duplas = dRes.data ?? [];
    equipe = (pRes.data ?? [])
      .filter((p) => p.ativo && p.role !== "mentorado")
      .map((p) => ({
        id: p.id,
        role: p.role,
        papeis: (p.profile_papeis ?? []).map((r) => r.papel),
      }));
    profs = (pRes.data ?? []).map(({ profile_papeis, ...p }) => ({
      ...p,
      papeis: (profile_papeis ?? []).map((r) => r.papel),
      email: contatos.get(p.id)?.email ?? null,
      whatsapp: contatos.get(p.id)?.whatsapp ?? null,
    }));
    mentorados = mRes.data ?? [];
    turmas = [
      ...new Set(
        duplas
          .map((d) => turmaDaDupla(d, cronogramas))
          .filter((t): t is string => !!t)
      ),
    ].sort((a, b) => b.localeCompare(a, "pt-BR"));
  }

  // turma que só existe na fila (T3 recém-inscrita, sem dupla ainda) também
  // entra no seletor — senão a fila dela ficaria invisível no builder
  turmas = [...new Set([...turmas, ...inscricoes.map((i) => i.turma)])].sort(
    (a, b) => b.localeCompare(a, "pt-BR")
  );

  // deep-link ?turma=<valor cru> — só vira recorte se a turma existir;
  // valor estranho cai no default (turma mais recente) sem quebrar a URL
  const turmaInicial =
    typeof turmaParam === "string" &&
    (turmaParam === "todas" || turmas.includes(turmaParam))
      ? turmaParam
      : undefined;

  return (
    <RelatorioBuilder
      turmas={turmas}
      turmaInicial={turmaInicial}
      duplas={duplas}
      profs={profs}
      mentorados={mentorados}
      inscricoes={inscricoes}
      cronogramas={cronogramas}
      templates={templates}
      links={links}
      equipe={equipe}
      papelInicial={papelInicial}
    />
  );
}
