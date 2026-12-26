import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  ArrowUpRight,
  CaretRight,
  Certificate,
  CheckCircle,
  EnvelopeSimple,
  FileText,
  Handshake,
  LinkedinLogo,
  LockSimple,
  NotePencil,
  Path,
  UserSwitch,
  Warning,
  WhatsappLogo,
} from "@phosphor-icons/react/dist/ssr";
import { cn, maskCep, maskCpf } from "@/lib/utils";
import { getDocumentosPessoa, getMe, getPessoaPerfil } from "@/lib/queries";
import { getResumoFormacao } from "@/lib/queries-presenca";
import { avatarPublicUrl } from "@/lib/avatar";
import { gravatarUrlSeExiste } from "@/lib/gravatar";
import { demoRole } from "@/lib/demo/mode";
import {
  situacaoDaDupla,
  SITUACAO_DUPLA_LABEL,
  type DuplaDesfecho,
} from "@/lib/dupla-desfecho";
import {
  COR_RACA_LABELS,
  disponibilidadeTexto,
  ESCOLARIDADE_LABELS,
  formatDate,
  formatDiaMes,
  formatWhatsApp,
  foraDoPrograma,
  GENERO_LABELS,
  idade,
  linkSeguro,
  papelLabelComposto,
  PREF_GENERO_LABELS,
  SITUACAO_MENTORADO_LABEL,
  waChatLink,
} from "@/lib/ciclo";
import { temPapel } from "@/lib/types";
import type { DadosCivis } from "@/lib/types";
import { CapacidadeMentorDialog } from "@/components/capacidade-mentor-dialog";
import { CurriculoMentorado } from "@/components/curriculo-mentorado";
import { DocumentosPessoa } from "@/components/documentos-pessoa";
import { AssinaturasPessoa } from "@/components/assinaturas-pessoa";
import { Avatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DuplaAvatares } from "@/components/dupla-avatares";
import { DuplaNomes } from "@/components/dupla-nomes";
import { MentoradoActions } from "@/components/mentorado-actions";
import { PessoaActions } from "@/components/pessoa-actions";
import {
  GrupoDaFicha,
  LinhaDaFicha,
  type LinhaDaFichaDado,
} from "@/components/pessoa-dados";
import { PessoaMural, type MuralNota } from "@/components/pessoa-mural";
import { TITULOS } from "@/components/perfil/dados";
import { VoltarLink } from "@/components/voltar-link";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const perfil = await getPessoaPerfil(id);
  return { title: perfil ? perfil.pessoa.nome : "Pessoa" };
}

/** Situação da dupla na linha do perfil — minúscula pra correr no meta
 *  ("em andamento · desde 12/03"), rótulo único do mapa canônico. */
const situacaoTxt = (d: { status: string; desfecho?: DuplaDesfecho | null }) =>
  SITUACAO_DUPLA_LABEL[situacaoDaDupla(d)].toLowerCase();

/** Campo da ficha — ícone de escaneio + rótulo pequeno sobre o
 *  valor: leitura de perfil, não de resposta de formulário. Some quando o
 *  valor é vazio, exceto pra coordenação (`sempre` → "Não informado"
 *  distingue "não preenchido" de "sem permissão": pros demais os sensíveis
 *  nem chegam — vêm null do grant). O ícone é opcional: blocos documentais
 *  (dados civis) não o usam. */
function Linha({
  icone,
  rotulo,
  valor,
  sempre,
  className,
}: {
  icone?: React.ReactNode;
  rotulo: string;
  valor: string | null | undefined;
  sempre?: boolean;
  className?: string;
}) {
  if (!valor && !sempre) return null;
  return (
    <div className={cn("flex items-start gap-2.5 py-3", className)}>
      {icone && (
        <span aria-hidden className="mt-0.5 shrink-0 text-muted-foreground/70">
          {icone}
        </span>
      )}
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">
          {rotulo}
        </dt>
        <dd className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
          {valor || <span className="text-muted-foreground">Não informado</span>}
        </dd>
      </div>
    </div>
  );
}

/** Lockup da dupla em miniatura — círculo lime (mentor) + círculo amarelo
 *  (mentorado) sobrepostos, o "e •" do logo. Título do card Duplas. */
function DuplaIcone() {
  return (
    <svg width={15} height={15} viewBox="0 0 16 16" aria-hidden className="shrink-0">
      <circle cx={5.8} cy={8} r={4.4} fill="var(--brand-lime)" />
      <circle cx={10.8} cy={8} r={3} fill="var(--role-mentorado)" />
    </svg>
  );
}

/** Stat do resumo de mentoria — valor com estado: "ok" verde com check,
 *  "pendente" warn com Warning (o que pede ação da coordenação). */
function Stat({
  rotulo,
  valor,
  estado = "neutro",
  acao,
}: {
  rotulo: string;
  valor: string;
  estado?: "ok" | "pendente" | "neutro";
  acao?: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd
        className={cn(
          "mt-0.5 flex items-center gap-1.5 text-sm font-semibold",
          estado === "ok" && "text-[var(--ok-text)]",
          estado === "pendente" && "text-[var(--warn-text)]"
        )}
      >
        {estado === "ok" && (
          <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
        )}
        {estado === "pendente" && (
          <Warning size={14} weight="fill" aria-hidden className="shrink-0" />
        )}
        <span className="min-w-0">{valor}</span>
      </dd>
      {acao}
    </div>
  );
}

/** Endereço em linha única — "Rua X, 12 · ap 71 · Bairro · Cidade/UF · CEP". */
function enderecoTxt(e: DadosCivis["endereco"] | null | undefined): string | null {
  if (!e) return null;
  const partes = [
    [e.logradouro, e.numero].filter(Boolean).join(", ") || null,
    e.complemento,
    e.bairro,
    [e.cidade, e.uf].filter(Boolean).join("/") || null,
    e.cep ? `CEP ${maskCep(e.cep)}` : null,
  ].filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}

export default async function PessoaPerfilPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [perfil, me] = await Promise.all([getPessoaPerfil(id), getMe()]);
  if (!perfil || !me) notFound();

  // o próprio cadastro cai no /perfil (lá se edita). A ficha de colega é
  // interna mas aberta — o que cada papel enxerga nela é decidido seção a
  // seção abaixo, espelhando os grants do banco (sensíveis só chegam
  // preenchidos pra coordenação, contato só pra quem tem vínculo)
  const ehMentor =
    temPapel(me, "mentor_dpp") || temPapel(me, "mentor_especialista");
  const ehStaff = me.role === "coordenacao" || me.role === "supervisor";
  if (perfil.tipo === "profile" && perfil.pessoa.id === me.id) redirect("/perfil");
  // mentorado fora de vínculo: o RLS já barrou quem não alcança (query voltou null)

  const p = perfil.pessoa;
  const souCoord = me.role === "coordenacao";
  // escreve no mural: staff sempre; mentor só no mural do mentorado da
  // própria dupla — duplas já vem filtrada pelo RLS, então basta o vínculo
  const podeAnotar =
    ehStaff || (ehMentor && perfil.tipo === "mentorado" && perfil.duplas.some((d) => d.mentor?.id === me.id));

  const ehMentorado = perfil.tipo === "mentorado";
  const avatarSrc = p.avatar_path ? avatarPublicUrl(p.avatar_path) : null;
  const demo = await demoRole();
  const gravatar =
    !demo && !ehMentorado && "email" in p && p.email
      ? await gravatarUrlSeExiste(p.email)
      : null;
  const wa = waChatLink(p.whatsapp);

  // apresentação profissional (0030) — só profiles têm; o card some quando
  // nada foi preenchido (perfil vazio não é um estado a exibir)
  const perfilPro =
    perfil.tipo === "profile"
      ? {
          bio: perfil.pessoa.bio,
          linkedin: linkSeguro(perfil.pessoa.linkedin),
          areas: perfil.pessoa.areas?.length
            ? perfil.pessoa.areas
            : (perfil.mentorProfile?.areas ?? []),
          voluntariado: perfil.pessoa.voluntariado,
        }
      : null;

  // ---------- ficha de cadastro/matching (0034) ----------
  // Públicas (grant de coluna) preenchem pra quem alcança a página; os 4
  // sensíveis só vêm preenchidos pra coordenação (view *_pessoal) — pros
  // demais chegam null e a linha some. Pra coord a linha diz "Não
  // informado" pra distinguir "não preenchido" de "sem permissão".
  const local = [p.cidade, p.uf].filter(Boolean).join(" · ") || null;
  const anos = idade(p.data_nascimento);
  const nascimentoTxt = p.data_nascimento
    ? `${p.data_nascimento.slice(0, 10).split("-").reverse().join("/")}${anos != null ? ` (${anos} anos)` : ""}`
    : null;
  const interesses = p.interesses ?? [];
  // refs já estreitadas por tipo — cargo/empresa só existem em profile,
  // escolaridade/objetivos só em mentorado
  const prof = perfil.tipo === "profile" ? perfil.pessoa : null;
  const ment = perfil.tipo === "mentorado" ? perfil.pessoa : null;
  // saída do programa (0077) — a ficha mostra a situação e o ⋮ oferece
  // marcar/reativar; dupla viva vira link de bloqueio (o rito mora nela)
  const foraMent = ment ? foraDoPrograma(ment) : false;
  const duplaVivaMent = ehMentorado
    ? (perfil.duplas.find(
        (d) => d.status === "ativa" || d.status === "pausada"
      )?.id ?? null)
    : null;
  const mp = perfil.tipo === "profile" ? perfil.mentorProfile : null;
  // pools separadas por trilha (WP6b): o híbrido tem as duas — papel
  // EFETIVO decide quais stats existem (o papel de mentor pode viver só em
  // profile_papeis, com primário sup/coord); pro híbrido a pool do papel
  // primário vem primeiro
  const ehMentorHibrido =
    !!prof &&
    temPapel(prof, "mentor_dpp") &&
    temPapel(prof, "mentor_especialista");
  const trilhasMentor: ("dpp" | "especialista")[] = ehMentorHibrido
    ? prof?.role === "mentor_especialista"
      ? ["especialista", "dpp"]
      : ["dpp", "especialista"]
    : [temPapel(prof, "mentor_especialista") ? "especialista" : "dpp"];
  const capPorTrilha = (t: "dpp" | "especialista") =>
    t === "especialista" ? (mp?.capacidade_especialista ?? 1) : (mp?.capacidade ?? 1);
  // X/Y da capacidade (REALIZA-116): ativas+pausadas do mentor POR TRILHA
  // — só pra coordenação. perfil.duplas chega escopado pelo RLS: pro
  // supervisor o recorte seria só as duplas dele e o X mentiria ("0/1" pra
  // mentor cheio supervisionado por outro) — por isso o stat sem uso
  // quando não é coord
  const emUsoPorTrilha = (t: "dpp" | "especialista") =>
    souCoord && mp
      ? perfil.duplas.filter(
          (d) =>
            d.mentor?.id === p.id &&
            (d.trilha ?? "dpp") === t &&
            (d.status === "ativa" || d.status === "pausada")
        ).length
      : null;
  const cargoEmpresa =
    prof && [prof.cargo, prof.empresa].filter(Boolean).join(" · ") || null;
  // supervisor só lê presença de mentor que supervisiona (RLS via duplas,
  // 0040) — fora desse escopo a linha mostraria um "0 de 2" falso; coordenação
  // vê sempre. perfil.duplas já vem escopado pelo RLS, então basta o vínculo
  const podeVerFormacao =
    souCoord || perfil.duplas.some((d) => d.mentor?.id === p.id);
  // presença nos encontros de formação do ciclo — derivado de presencas;
  // complementa o checklist: formacao_ok segue valendo (pode ser exceção manual)
  const resumoFormacao =
    mp && podeVerFormacao ? await getResumoFormacao(p.id) : null;
  const dispTxt = disponibilidadeTexto(mp?.disponibilidade);
  const dispMentoradoTxt = disponibilidadeTexto(ment?.disponibilidade);
  // documentos do intake (0054) — coord-only; pra outro papel a query
  // nem dispara. Na conta de um jovem o alvo é a ficha canônica: sem o
  // apontador a seção ofereceria o pool de documentos de staff
  const docTipo = ehMentorado || perfil.fichaJovem ? "mentorado" : "profile";
  const docId = perfil.fichaJovem?.id ?? p.id;
  const documentos = souCoord
    ? await getDocumentosPessoa(docTipo, docId)
    : [];
  // dados civis + responsável (0046) — chegam null fora da coordenação
  // (view *_pessoal); renderizam fechados num Collapsible no fim do Cadastro
  const civis = p.dados_civis ?? null;
  const resp = ment?.responsavel ?? null;
  const lgpdVisivel = Boolean(
    prof && ehStaff && (prof.consent_lgpd_em != null || souCoord)
  );

  // ---------- linhas da ficha ----------
  // só a coordenação edita, e só o que o formulário dela já tem
  const passoContato = "Identificação e contato";
  const passoOnde = "Onde vive e origem";
  const passoFim = "Interesses e objetivos";
  const passoPessoal = "Dados pessoais";
  const passoMentor = "Ficha de mentor";
  const em = (passo: string, campo: string) =>
    souCoord ? { passo, campo } : undefined;
  const doJovem = (passo: string, campo: string) =>
    ment ? em(passo, campo) : undefined;
  const pessoal = (passoJovem: string, idJovem: string, idEquipe: string) =>
    ment ? em(passoJovem, idJovem) : em(passoPessoal, idEquipe);
  const ehMentorDaFicha =
    !!prof &&
    (temPapel(prof, "mentor_dpp") || temPapel(prof, "mentor_especialista"));
  const prefPar = p.pref_genero_par
    ? PREF_GENERO_LABELS[p.pref_genero_par]
    : null;

  const contato: LinhaDaFichaDado[] = [
    {
      rotulo: TITULOS.whatsapp,
      valor: p.whatsapp ? formatWhatsApp(p.whatsapp) : null,
      editar: em(passoContato, ment ? "#em_whatsapp" : "#e_whatsapp"),
    },
    {
      rotulo: "E-mail",
      valor: p.email,
      editar: em(passoContato, ment ? "#em_email" : "#e_email"),
    },
  ];
  const sobre: LinhaDaFichaDado[] = [
    {
      rotulo: "Nome social",
      valor: p.nome_social,
      editar: em(passoContato, ment ? "#em_social" : "#e_social"),
    },
    {
      rotulo: "Nascimento",
      valor: nascimentoTxt,
      editar: pessoal(passoContato, "#em_nasc", "#e_nasc"),
    },
    {
      rotulo: "Gênero",
      valor: p.genero ? GENERO_LABELS[p.genero] : null,
      editar: pessoal(passoContato, '[name="genero"]', '[name="genero"]'),
    },
    {
      rotulo: "Cor/raça",
      valor: p.cor_raca ? COR_RACA_LABELS[p.cor_raca] : null,
      editar: pessoal(passoContato, '[name="cor_raca"]', '[name="cor_raca"]'),
    },
    {
      rotulo: TITULOS.escolaridade,
      valor: ment?.escolaridade ? ESCOLARIDADE_LABELS[ment.escolaridade] : null,
      editar: doJovem(passoOnde, '[name="escolaridade"]'),
    },
    { rotulo: "Cargo", valor: prof?.cargo },
    { rotulo: "Empresa", valor: prof?.empresa },
    { rotulo: TITULOS.bio, valor: perfilPro?.bio },
    { rotulo: "Áreas de atuação", valor: perfilPro?.areas.join(", ") },
    { rotulo: "Voluntariado", valor: perfilPro?.voluntariado },
    {
      rotulo: TITULOS.interesses,
      valor: interesses.join(", "),
      editar: doJovem(passoFim, '[aria-label^="Digite um interesse"]'),
    },
    {
      rotulo: "ONG de origem",
      valor: ment?.ong_origem,
      editar: doJovem(passoOnde, "#em_ong"),
    },
    {
      rotulo: "Como chegou",
      valor: p.origem,
      editar: doJovem(passoOnde, "#em_origem"),
    },
    // trilha de compliance, não perfil: fora da visão de colega
    {
      rotulo: "LGPD",
      valor:
        prof && lgpdVisivel
          ? prof.consent_lgpd_em
            ? `Consentimento em ${formatDate(prof.consent_lgpd_em)}`
            : "Sem consentimento registrado"
          : null,
    },
    ...(!ment && !ehMentorDaFicha ? [{ rotulo: TITULOS.motivacao, valor: p.motivacao }] : []),
  ];
  const mentoria: LinhaDaFichaDado[] = [
    // situação da 0077: some pra ativo sem histórico de saída
    {
      rotulo: "Situação",
      valor:
        ment && (foraMent || ment.saiu_em)
          ? [
              SITUACAO_MENTORADO_LABEL[ment.situacao ?? "ativo"],
              ment.saiu_em ? `em ${formatDiaMes(ment.saiu_em)}` : null,
              ment.motivo_saida,
            ]
              .filter(Boolean)
              .join(" · ")
          : null,
    },
    ...(ment
      ? [
          {
            rotulo: TITULOS.objetivos,
            valor: ment.objetivos,
            editar: em(passoFim, "#em_objetivos"),
          },
          {
            rotulo: TITULOS.disponibilidade,
            valor: dispMentoradoTxt,
            editar: em("Disponibilidade semanal", '[role="gridcell"] [tabindex="0"]'),
          },
        ]
      : []),
    ...(ment || ehMentorDaFicha
      ? [
          {
            rotulo: TITULOS.motivacao,
            valor: p.motivacao,
            editar: doJovem(passoFim, "#em_motivacao"),
          },
          {
            rotulo: "Preferência de par",
            valor: prefPar,
            editar: ment
              ? em(passoFim, '[name="pref_genero_par"]')
              : em(passoMentor, '[name="pref_genero_par"]'),
          },
        ]
      : []),
  ];
  const onde: LinhaDaFichaDado[] = [
    {
      rotulo: TITULOS.local,
      valor: local,
      editar: ment ? em(passoOnde, "#em_cidade") : em(passoPessoal, "#e_cidade"),
    },
  ];
  // o que o termo precisa: atalho pro passo certo, dentro do bloco fechado
  const civisLinhas: LinhaDaFichaDado[] = [
    {
      rotulo: "Dados civis",
      valor: civis ? "Editar" : null,
      editar: em(
        ment ? "Documentos do(a) jovem (termo de participação)" : "Documentos (termo de adesão)",
        '[name="civis_rg"]'
      ),
    },
    {
      rotulo: "Responsável legal",
      valor: resp ? "Editar" : null,
      editar: doJovem("Responsável legal (autorização de menor)", "#em_parentesco"),
    },
  ];

  // presença nos encontros de formação do ciclo vs. checklist — os dois
  // sinais num stat só ("formação" aparece uma vez, consolidada)
  const formacaoTxt = !resumoFormacao
    ? "—"
    : resumoFormacao.total === 0
      ? mp?.formacao_ok
        ? "Concluída"
        : "Pendente"
      : `${resumoFormacao.presentes} de ${resumoFormacao.total} ${
          resumoFormacao.total === 1 ? "encontro" : "encontros"
        }`;
  const formacaoPendente =
    !mp?.formacao_ok ||
    (resumoFormacao != null &&
      resumoFormacao.total > 0 &&
      resumoFormacao.presentes < resumoFormacao.total);

  // RLS devolve só as minhas notas — o feed não precisa de autor
  const notas: MuralNota[] = perfil.notas.map((n) => ({
    id: n.id,
    texto: n.texto,
    created_at: n.created_at,
  }));
  // o rail de 340px só existe quando tem conteúdo — na ficha de colega
  // (sem duplas visíveis, documentos nem notas) ele ficaria um vão morto
  const temRail =
    souCoord || perfil.duplas.length > 0 || podeAnotar || notas.length > 0;

  return (
    <div className="space-y-4">
      {/* todos os papéis têm a aba /pessoas — voltar pra lá; perfil sem
          papel (acesso pendente) cai na home */}
      <VoltarLink fallback={me.role ? "/pessoas" : "/"} />

      {/* quem é primeiro (foto, nome, papel), contato logo abaixo */}
      <header className="rounded-xl bg-card shadow-[var(--shadow-border)]">
        <div className="px-4 pb-4 sm:px-6 sm:pb-5">
          <div className="flex items-center gap-4 pt-4 sm:pt-5">
            <Avatar
              nome={p.nome}
              src={avatarSrc}
              fallbackSrc={gravatar}
              papel={ehMentorado ? "mentorado" : undefined}
              size={80}
              className="shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-[2rem]">
                {p.nome}
              </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted-foreground">
            {ehMentorado ? (
              <>
                <Badge variant="outline" className="gap-1.5 font-normal">
                  <span aria-hidden className="size-1.5 rounded-full bg-[var(--role-mentorado)]" />
                  Mentorado
                </Badge>
                {/* saída do programa (0077) — no header, não escondida no
                    cadastro: era o "só descobre vendo a dupla encerrada" */}
                {foraMent && ment && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-normal",
                      ment.situacao === "desistente" &&
                        "border-[var(--warn)]/60 text-[var(--warn-text)]"
                    )}
                  >
                    {SITUACAO_MENTORADO_LABEL[ment.situacao ?? "ativo"]}
                    {ment.saiu_em ? ` · ${formatDiaMes(ment.saiu_em)}` : ""}
                  </Badge>
                )}
                {/* convite de acesso (0180) — a conta do jovem nasce no
                    envio; "convite enviado" até o onboarding dela */}
                {souCoord &&
                  ment &&
                  !foraMent &&
                  ment.email &&
                  !ment.conta?.onboarded_em && (
                    <Badge variant="outline" className="font-normal text-muted-foreground">
                      {ment.profile_id ? "Convite enviado" : "Não convidado"}
                    </Badge>
                  )}
                {/* conta vinculada (0066): após a promoção a mentor
                    (REALIZA-159) é a porta pra ficha de equipe da mesma
                    pessoa — a ficha de jovem segue sendo o histórico */}
                {souCoord && ment?.profile_id && (
                  <Link
                    href={`/pessoas/${ment.profile_id}`}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                  >
                    <UserSwitch size={13} aria-hidden />
                    conta na plataforma
                  </Link>
                )}
                {"ong_origem" in p && p.ong_origem && <span>{p.ong_origem}</span>}
              </>
            ) : (
              <>
                <Badge variant="outline" className="font-normal">
                  {"role" in p ? papelLabelComposto(p) : "Sem papel definido"}
                </Badge>
                {/* estado operacional do cadastro é coisa de staff — colega
                    não precisa saber se a conta está ativa */}
                {ehStaff && "ativo" in p && !p.ativo && (
                  <Badge variant="outline" className="border-[var(--danger)]/50 text-[var(--danger-text)]">
                    inativa
                  </Badge>
                )}
                {/* o convite já cria a conta — "entrou" se mede pelo
                    onboarded_em, não pelo user_id (0180) */}
                {ehStaff && "user_id" in p && p.ativo && !p.onboarded_em && (
                  <Badge variant="outline" className="font-normal text-muted-foreground">
                    {p.user_id
                      ? "Convite enviado, aguardando primeiro acesso"
                      : "Não convidado ainda"}
                  </Badge>
                )}
                {/* conta de jovem vinculada: esta página é a CONTA — dupla,
                    encontros e documentos moram na ficha de mentorado
                    (espelho do "conta na plataforma" do outro lado) */}
                {perfil.fichaJovem && (
                  <Link
                    href={`/pessoas/${perfil.fichaJovem.id}`}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                  >
                    <UserSwitch size={13} aria-hidden />
                    ficha de jovem
                  </Link>
                )}
              </>
            )}
            {/* grupos de meta numa linha só, separados por · — sem o
                separador dois spans colados liam como uma frase só */}
            {(cargoEmpresa || local) && (
              <span>{[cargoEmpresa, local].filter(Boolean).join(" · ")}</span>
            )}
          </div>
            </div>
          </div>
            {/* contato + ações — chips secundários; edição mora no ⋮ */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <WhatsappLogo aria-hidden />
                  WhatsApp
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
              )}
              {"email" in p && p.email && (
                <a
                  href={`mailto:${p.email}`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                  })}
                >
                  <EnvelopeSimple aria-hidden />
                  E-mail
                </a>
              )}
              {/* LinkedIn mora junto dos contatos — links de perfil são
                  contato, não conteúdo do Sobre */}
              {perfilPro?.linkedin && (
                <a
                  href={perfilPro.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <LinkedinLogo aria-hidden />
                  LinkedIn
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
              )}
              {souCoord &&
                (perfil.tipo === "profile" ? (
                  <PessoaActions
                    pessoa={perfil.pessoa}
                    podeExcluir={!perfil.pessoa.user_id && perfil.duplas.length === 0}
                  />
                ) : (
                  <MentoradoActions
                    mentorado={perfil.pessoa}
                    temDupla={perfil.duplas.length > 0}
                    duplaVivaId={duplaVivaMent}
                  />
                ))}
            </div>
        </div>
      </header>

      {/* dados à esquerda; vínculos, currículo, documentos e notas à direita.
          minmax(0,1fr) evita o min-content estourar a página */}
      <div
        className={cn(
          "grid items-start gap-4",
          temRail ? "lg:grid-cols-2 lg:[&>*]:min-w-0" : "max-w-3xl"
        )}
      >
        <div className="min-w-0 space-y-4">
          <section
            aria-labelledby="ficha-dados"
            className="rounded-xl bg-card px-4 py-3 shadow-[var(--shadow-border)] sm:px-5"
          >
            <h2 id="ficha-dados" className="text-lg font-semibold tracking-tight">
              Cadastro
            </h2>
            {anos != null && anos < 18 && (
              <p className="mt-2 rounded-lg bg-[var(--warn-bg)] px-2.5 py-1.5 text-xs text-[var(--warn-text)]">
                Menor de idade: precisa do termo do jovem assinado e da
                autorização do responsável.
                {souCoord && " Confira em Documentos e assinaturas."}
              </p>
            )}
          <GrupoDaFicha titulo="Contato" pessoaId={p.id} linhas={contato} />
          <GrupoDaFicha titulo="Sobre" pessoaId={p.id} linhas={sobre} />
          <GrupoDaFicha titulo="Mentoria" pessoaId={p.id} linhas={mentoria} />
          <GrupoDaFicha titulo="Endereço" pessoaId={p.id} linhas={onde}>
            {/* dados civis (0046): coord-only e fechados, como sempre */}
            {souCoord && (
              <div className="border-t border-border/60 pt-1">
                <Collapsible.Root>
                  <Collapsible.Trigger className="group flex min-h-11 w-full items-center gap-1.5 rounded-lg text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <LockSimple size={14} aria-hidden className="shrink-0 text-muted-foreground" />
                    {resp ? "Dados civis e responsável" : "Dados civis"}
                    <CaretRight
                      size={14}
                      aria-hidden
                      className="ml-auto shrink-0 text-muted-foreground transition-transform duration-150 group-data-[panel-open]:rotate-90"
                    />
                  </Collapsible.Trigger>
                  <Collapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden">
                            <dl className="pt-1 sm:grid sm:grid-cols-2 sm:gap-x-8">
                              <Linha rotulo="Nome civil" valor={civis?.nome_civil} sempre />
                              <Linha rotulo="RG" valor={civis?.rg} sempre />
                              <Linha rotulo="CPF" valor={civis?.cpf ? maskCpf(civis.cpf) : null} sempre />
                              <Linha
                                rotulo="Nascimento"
                                valor={civis?.data_nascimento ? formatDate(civis.data_nascimento) : null}
                                sempre
                              />
                              <Linha
                                rotulo="Endereço"
                                valor={enderecoTxt(civis?.endereco)}
                                sempre
                                className="sm:col-span-2"
                              />
                            </dl>
                            {resp && (
                              <>
                                <p className="mt-1 border-t border-border/60 pt-2.5 text-xs font-medium text-muted-foreground">
                                  Responsável legal{resp.parentesco ? ` · ${resp.parentesco}` : ""}
                                </p>
                                <dl className="sm:grid sm:grid-cols-2 sm:gap-x-8">
                                  <Linha rotulo="Nome civil" valor={resp.nome_civil} sempre />
                                  <Linha rotulo="RG" valor={resp.rg} sempre />
                                  <Linha rotulo="CPF" valor={resp.cpf ? maskCpf(resp.cpf) : null} sempre />
                                  <Linha
                                    rotulo="Nascimento"
                                    valor={resp.data_nascimento ? formatDate(resp.data_nascimento) : null}
                                    sempre
                                  />
                                  <Linha
                                    rotulo="Endereço"
                                    valor={enderecoTxt(resp.endereco)}
                                    sempre
                                    className="sm:col-span-2"
                                  />
                                </dl>
                              </>
                            )}
                    <ul className="divide-y divide-border/60 border-t border-border/60">
                      {civisLinhas
                        .filter((l) => l.editar)
                        .map((l) => (
                          <LinhaDaFicha key={l.rotulo} pessoaId={p.id} {...l} />
                        ))}
                    </ul>
                  </Collapsible.Panel>
                </Collapsible.Root>
              </div>
            )}
          </GrupoDaFicha>
          </section>
      {/* resumo da mentoria — faixa leve logo abaixo do header: o estado
          operacional do mentor pra quem opera o programa (capacidade,
          formação consolidada num stat só, termo, disponibilidade);
          experiência e formação externa vão como linhas secundárias */}
      {mp && ehStaff && (
        <section className="rounded-xl bg-card px-4 py-4 shadow-[var(--shadow-border)] sm:px-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Handshake size={15} aria-hidden className="shrink-0 text-muted-foreground" />
            {ehMentorHibrido
              ? "Mentoria"
              : trilhasMentor[0] === "especialista"
                ? "Mentoria especialista"
                : "Mentoria DPP"}
          </h2>
          <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3.5 sm:grid-cols-4 lg:grid-cols-2">
            {/* a pool mostrada é a da trilha (0073); o híbrido tem as duas,
                cada uma com X/Y e ajuste próprios — a trilha explícita
                impede o server de derivar a pool do papel primário. O
                ajuste fino é coord-only — o dialog reusa o guard do
                mentor_profiles */}
            {trilhasMentor.map((t) => {
              const capacidade = capPorTrilha(t);
              const emUso = emUsoPorTrilha(t);
              return (
                <Stat
                  key={t}
                  rotulo={
                    ehMentorHibrido
                      ? t === "especialista"
                        ? "Capacidade especialista"
                        : "Capacidade DPP"
                      : "Capacidade"
                  }
                  valor={
                    emUso != null
                      ? `${emUso}/${capacidade} ${capacidade === 1 ? "dupla" : "duplas"}`
                      : `${capacidade} ${capacidade === 1 ? "dupla" : "duplas"}`
                  }
                  estado={emUso != null && emUso >= capacidade ? "pendente" : "neutro"}
                  acao={
                    souCoord ? (
                      <CapacidadeMentorDialog
                        mentorId={p.id}
                        nome={p.nome}
                        atual={capacidade}
                        emUso={emUso ?? 0}
                        trilha={t}
                        trigger={
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            className="mt-0.5"
                          >
                            {emUso != null && emUso >= capacidade
                              ? "aumentar →"
                              : "ajustar"}
                          </Button>
                        }
                      />
                    ) : undefined
                  }
                />
              );
            })}
            <Stat
              rotulo="Formação inicial"
              valor={formacaoTxt}
              estado={formacaoPendente ? "pendente" : "neutro"}
            />
            <Stat
              rotulo="Termo"
              valor={mp.termo_ok ? "Assinado" : "Pendente"}
              estado={mp.termo_ok ? "ok" : "pendente"}
              acao={
                souCoord && !mp.termo_ok ? (
                  <a
                    href="#assinaturas"
                    className="mt-0.5 inline-block text-xs font-normal text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                  >
                    ver assinaturas
                  </a>
                ) : undefined
              }
            />
            <Stat rotulo="Disponibilidade" valor={dispTxt ?? "—"} />
          </dl>
          {(souCoord || mp.experiencia_previa || mp.formacao_externa) && (
            <dl className="mt-1 border-t border-border/60 text-[13px] ">
              <Linha
                icone={<Path size={15} />}
                rotulo="Experiência"
                valor={mp.experiencia_previa}
                sempre={souCoord}
              />
              <Linha
                icone={<Certificate size={15} />}
                rotulo="Formação externa"
                valor={mp.formacao_externa}
                sempre={souCoord}
              />
            </dl>
          )}
        </section>
      )}

        </div>

        {/* rail direito — referência operacional: vínculos, documentos
            (coord) e o caderno privado de notas */}
        {temRail && (
        <aside className="min-w-0 space-y-4">
          {/* Duplas — pra quem não é coord a RLS devolve só os vínculos do
              espectador: lista vazia diria "não tem dupla" e seria mentira
              (Fernanda tem dupla supervisionada por outra pessoa). Então só
              a coord vê o estado vazio; staff/colega vê o card só quando há
              o que mostrar */}
          {(souCoord || perfil.duplas.length > 0) && (
            <section className="rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-border)] sm:p-5">
              <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <DuplaIcone />
                Duplas
              </h2>
              {perfil.duplas.length === 0 ? (
                <p className="mt-2 text-muted-foreground">Nenhuma dupla no histórico.</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {perfil.duplas.map((d) => {
                    // na ficha de alguém da dupla, o nome dela não se repete
                    const outro =
                      d.mentorado?.id === p.id
                        ? d.mentor
                        : d.mentor?.id === p.id
                          ? d.mentorado
                          : null;
                    const papelDoOutro = !outro
                      ? null
                      : outro === d.mentorado
                        ? "jovem"
                        : d.trilha === "especialista"
                          ? "especialista"
                          : "mentor";
                    return (
                      <li key={d.id}>
                        <Link
                          href={`/duplas/${d.id}`}
                          prefetch={false}
                          className="group flex min-h-11 items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {outro ? (
                            <Avatar
                              nome={outro.nome}
                              src={outro.avatar_path ? avatarPublicUrl(outro.avatar_path) : null}
                              size={32}
                              className="shrink-0"
                            />
                          ) : (
                            d.mentor &&
                            d.mentorado && (
                              <DuplaAvatares mentor={d.mentor} mentorado={d.mentorado} size={32} />
                            )
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm">
                              {outro ? (
                                outro.nome
                              ) : d.mentor && d.mentorado ? (
                                <DuplaNomes mentor={d.mentor.nome} mentorado={d.mentorado.nome} />
                              ) : (
                                "Dupla"
                              )}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {[
                                papelDoOutro,
                                situacaoTxt(d),
                                d.iniciada_em ? `desde ${formatDate(d.iniciada_em)}` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <ArrowUpRight
                            size={13}
                            aria-hidden
                            className="shrink-0 text-muted-foreground transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-foreground"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* currículo do mentorado (0081) — documento confidencial do
              matching: staff lê (a view mentorados_curriculo já escopa o
              auxiliar executivo às duplas dele), só a coord gerencia. Fica
              fora da gaveta de documentos porque o auxiliar também consulta
              — e o cadeado no título marca a confidencialidade */}
          {ehMentorado && ehStaff && (
            <CurriculoMentorado
              mentoradoId={p.id}
              curriculoPath={ment?.curriculo_path}
              curriculoUrl={linkSeguro(ment?.curriculo_url)}
              podeEditar={souCoord}
            />
          )}

          {/* documentos + termos — coord-only ponta a ponta. A
              gaveta nasce fechada: o cabeçalho com a contagem já diz o que
              tem dentro e a ficha fica leve; id próprio porque o stat
              "Termo" pendente aponta pra cá */}
          {souCoord && (
            <section
              id="assinaturas"
              className="scroll-mt-20 rounded-xl bg-card text-sm shadow-[var(--shadow-border)]"
            >
              <Collapsible.Root>
                <Collapsible.Trigger className="group flex min-h-12 w-full items-center gap-2 rounded-xl px-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5">
                  <FileText size={15} aria-hidden className="shrink-0 text-muted-foreground" />
                  <span className="text-sm font-semibold">
                    Documentos e assinaturas
                  </span>
                  <CaretRight
                    size={13}
                    aria-hidden
                    className="ml-auto shrink-0 text-muted-foreground transition-transform duration-150 group-data-[panel-open]:rotate-90"
                  />
                </Collapsible.Trigger>
                <Collapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden">
                  <div className="border-t border-border/60 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
                    {/* anexos do form de inscrição (0054) — RG, comprovante,
                        currículo. Na conta de jovem os alvos são a ficha
                        canônica (docTipo/docId acima) */}
                    <DocumentosPessoa
                      tipo={docTipo}
                      pessoaId={docId}
                      documentos={documentos}
                    />
                    <div className="mt-4 border-t border-border pt-3">
                      <AssinaturasPessoa
                        tipo={docTipo}
                        id={docId}
                        nome={perfil.fichaJovem?.nome ?? p.nome}
                        whatsapp={perfil.fichaJovem?.whatsapp ?? p.whatsapp}
                        voluntario={"voluntario" in p ? p.voluntario : undefined}
                      />
                    </div>
                  </div>
                </Collapsible.Panel>
              </Collapsible.Root>
            </section>
          )}

          {/* mural de notas — o cadeado no título carrega sozinho o sinal
              de privacidade; some quando não há nada pra ler nem permissão
              pra escrever (ficha de colega) */}
          {(podeAnotar || notas.length > 0) && (
            <section className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold tracking-tight">
                <NotePencil size={15} aria-hidden className="shrink-0 text-muted-foreground" />
                Notas
                <LockSimple
                  size={13}
                  role="img"
                  aria-label="Privadas: só você vê"
                  className="text-muted-foreground"
                />
              </h2>
              <PessoaMural
                pessoaId={p.id}
                tipo={perfil.tipo}
                notas={notas}
                podeAnotar={podeAnotar}
                nomePessoa={p.nome}
              />
            </section>
          )}
        </aside>
        )}
      </div>
    </div>
  );
}
