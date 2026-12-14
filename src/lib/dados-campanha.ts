import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getMe, getMinhasDuplas, getDupla, getCicloEventos } from "./queries";
import { getMeuMentorProfile } from "./queries";
import { getMinhaAssinaturaTermo } from "./queries-assinaturas";
import { getMinhaGrade } from "./queries-especialista";
import {
  getJovemPerfil,
  getJovemDuplas,
  getJovemEncontros,
  getJovemAssinaturas,
  getJovemJornada,
  getJovemRecessos,
  getJovemPlano,
} from "./queries-jovem";
import { getJovemAvaliacoes } from "./queries-avaliacao";
import {
  getCampanhaAnistiaStatus,
  getCampanhas,
  getCampanhaParticipanteProprio,
  getCampanhaAnistiaPrevia,
  getNumerosRematchKitJovem,
  progressoKitCompletoJovemDeCoberturas,
  type AnulacaoRegularizacaoCampanha,
} from "./queries-campanha";
import {
  acoesDaTrilha,
  avaliarEsperaKit,
  derivarCreditosAdulto,
  derivarCreditosJovem,
  estadoKitCompletoAdulto,
  estadoKitCompletoJovem,
  estadoKitPadraoAdulto,
  estadoKitPadraoJovem,
  esperadosKitCompletoJovem,
  tetoDaTrilha,
  unirDerivadoLedger,
  type CreditoCampanha,
  type EventoHabitoCampanha,
  type TrilhaAdultaCampanha,
} from "./campanha";
import { contagensResolucaoDaDupla } from "./relatorios/dados";
import { devidosDaDupla, disponibilidadeVazia } from "./ciclo";
import { mostrarCombinarPlanoJovem } from "./plano-gate-jovem";
import { turmaLonga } from "./turma";
import { temPapel, type Dupla, type Encontro, type JovemAssinatura } from "./types";
import type {
  EntregaKitVM,
  ItemChecklistCampanhaVM,
  PaginaCampanhaAdultoVM,
  PaginaCampanhaJovemVM,
  PassoElegivelRegularizacao,
  ResumoPontosVM,
} from "@/components/campanha/shared/tipos";
import { NOTA_ESTOQUE_PADRAO } from "@/components/campanha/shared/formatadores";

/** Adaptador servidor das superfícies reais da campanha 031. Toda leitura
 *  usa o cliente autenticado do request — a RLS e as views security barrier
 *  fazem o recorte de papel; nada aqui usa service role. O overlay
 *  operacional chega pelas queries de dupla (anexarOverlayOperacional) e o
 *  efeito de kit de rematch entra somente na régua de encontros do jovem. */

export type SuperficiesCampanha = {
  equipe: boolean;
  jovem: boolean;
  estudio3d: boolean;
};

/** Parse defensivo das flags de superfície: ausente ou malformado liga
 *  tudo, porque a configuração inicial aprovada é as três ligadas e a RPC
 *  de superfícies valida o formato antes de gravar. */
export function superficiesDe(campanha: { superficies: unknown }): SuperficiesCampanha {
  const bruto = campanha.superficies as Record<string, unknown> | null;
  return {
    equipe: bruto?.equipe !== false,
    jovem: bruto?.jovem !== false,
    estudio3d: bruto?.estudio3d !== false,
  };
}

/** Campanha de referência da v1: a mais recente. O índice do banco garante
 *  no máximo uma ativa; quando inativa/encerrada, ainda é a edição cujas
 *  conquistas permanecem visíveis. */
export const getCampanhaAtual = cache(async () => {
  const campanhas = await getCampanhas();
  return campanhas[0] ?? null;
});

function jsonTemCelulas(valor: unknown): boolean {
  if (!valor || typeof valor !== "object") return false;
  const celulas = (valor as { celulas?: unknown }).celulas;
  return Array.isArray(celulas) && celulas.length > 0;
}

/** Marca alta inferida do ledger: como o ledger é monotônico, um marco já
 *  consolidado nunca pode regredir com a operação atual. Espelha a regra do
 *  job sem depender de service role. */
export function marcoInferidoDoLedger(chaves: ReadonlySet<string>, s0: number): number {
  if (s0 <= 0) return 0;
  if (chaves.has("regularizacao:zero")) return s0;
  for (const marco of [100, 75, 50, 25]) {
    if (chaves.has(`regularizacao:${marco}`)) {
      return Math.ceil((marco * s0) / 100);
    }
  }
  return chaves.has("regularizacao:primeiro") ? 1 : 0;
}

function dataSegura(valor: string | null | undefined): Date | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

function mapEntrega(
  status: string | null,
  entregueEm: string | null
): EntregaKitVM {
  if (!status) return { status: "nao_aplicavel" };
  if (status === "entregue") return { status: "entregue", dataEm: entregueEm };
  if (status === "bloqueada" || status === "ajuste_operacional") {
    return { status: "bloqueada_revisao" };
  }
  return { status: "aguardando_combinado" };
}

type LinhaParticipante = {
  trilha: string | null;
  s0: number | null;
  kit_padrao_em: string | null;
  kit_completo_em: string | null;
  kit_completo_pendente_desde: string | null;
  em_revisao: boolean | null;
  entrega_status: string | null;
  entregue_em: string | null;
};

async function getLedgerProprio(campanhaId: string): Promise<CreditoCampanha[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campanha_pontos")
    .select("chave, pontos, origem")
    .eq("campanha_id", campanhaId);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    chave: row.chave,
    pontos: row.pontos,
    origem: row.origem === "excecao" ? "excecao" : "derivado",
  }));
}

async function getFeedbackEnviado(profileId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("formulario_respostas")
    .select("id")
    .eq("promovido_profile_id", profileId)
    .limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

function resumoPontos(
  derivados: readonly CreditoCampanha[],
  ledger: readonly CreditoCampanha[],
  teto: number
): ResumoPontosVM {
  const uniao = unirDerivadoLedger(derivados, ledger);
  return {
    total: uniao.total,
    consolidados: uniao.total - uniao.totalAConsolidar,
    aConsolidar: uniao.totalAConsolidar,
    teto,
    creditos: uniao.creditos,
  };
}

function esperaDeLinha(
  part: LinhaParticipante | null,
  agora: Date,
  janela: { inicio: string; fim: string },
  requisitosCumpridos: boolean,
  temRegularizacaoViva: boolean
) {
  return avaliarEsperaKit({
    agora,
    janela,
    requisitosCumpridos,
    kitCompletoEm: dataSegura(part?.kit_completo_em),
    pendenteDesde: dataSegura(part?.kit_completo_pendente_desde),
    temRegularizacaoViva,
    contestacao: part?.em_revisao ? { criadaEm: agora, desfecho: null } : null,
  });
}

function itemDeRequisito(
  requisito: { chave: string; titulo: string; cumprido: boolean; detalhe?: string },
  acoes: ReadonlyMap<string, { rotulo: string; href: string }>,
  pontos?: number
): ItemChecklistCampanhaVM {
  const acao = !requisito.cumprido ? acoes.get(requisito.chave) : undefined;
  return {
    chave: requisito.chave,
    titulo: requisito.titulo.charAt(0).toUpperCase() + requisito.titulo.slice(1),
    cumprido: requisito.cumprido,
    obrigatorioKit: true,
    pontos,
    acao: acao ?? null,
    nota: requisito.detalhe ?? null,
  };
}

function detalheProximoPasso(
  rotulo: string,
  tituloRequisito: string | undefined,
  pontos: number | undefined,
  nomeKit: "Kit padrão" | "Kit completo"
): string | null {
  if (pontos != null && pontos > 0) {
    return `+${pontos} pts para o ${nomeKit}`;
  }
  const limpo = tituloRequisito?.trim();
  if (!limpo) return null;
  if (limpo.toLowerCase() === rotulo.trim().toLowerCase()) return null;
  return limpo;
}

function faseDaCampanha(
  campanha: { ativa: boolean; fim: string },
  participante: boolean,
  agora: Date
): "ativa" | "encerrada" | "desligada" | "inelegivel" {
  if (!participante) return "inelegivel";
  if (!campanha.ativa) return "desligada";
  const hojeSp = agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  if (hojeSp > campanha.fim) return "encerrada";
  return "ativa";
}

function eventosHabitoDeDuplas(duplas: readonly Dupla[], profileId: string): EventoHabitoCampanha[] {
  const eventos: EventoHabitoCampanha[] = [];
  for (const dupla of duplas) {
    const cobertos = new Set(dupla.regularizacao?.numeros ?? []);
    for (const encontro of dupla.encontros ?? []) {
      const registro = encontro.registro as
        | { created_by?: string | null; created_at?: string | null }
        | Array<{ created_by?: string | null; created_at?: string | null }>
        | null
        | undefined;
      const registros = Array.isArray(registro) ? registro : registro ? [registro] : [];
      const proprio = registros.find((r) => r.created_by === profileId);
      const realizadoBase = encontro.realizado_em ?? encontro.data_hora;
      if (!realizadoBase) continue;
      const realizadoEm = new Date(realizadoBase);
      if (Number.isNaN(realizadoEm.getTime())) continue;
      const criadoEm = (encontro as Encontro & { created_at?: string | null }).created_at;
      eventos.push({
        encontroId: encontro.id,
        duplaId: dupla.id,
        encontroRealizado: encontro.status === "realizado",
        registroProprioElegivel: Boolean(proprio),
        deRegularizacao: cobertos.has(Number(encontro.numero)),
        realizadoEm,
        agendadoEm: dataSegura(criadoEm) ?? realizadoEm,
        registradoEm: dataSegura(proprio?.created_at) ?? realizadoEm,
      });
    }
  }
  return eventos;
}

export type DadosPaginaAdulto = {
  vm: PaginaCampanhaAdultoVM;
  estudio3d: boolean;
  campanhaEncerrada: boolean;
};

/** Monta o VM real da superfície adulto/equipe. Retorna null quando não há
 *  campanha ou a superfície equipe está desligada — a rota traduz para 404,
 *  conforme FR-024 (kill switch esconde rotas sem apagar conquistas). */
export async function getDadosPaginaCampanhaAdulto(): Promise<DadosPaginaAdulto | null> {
  const me = await getMe();
  if (!me) return null;
  const campanha = await getCampanhaAtual();
  if (!campanha) return null;
  const superficies = superficiesDe(campanha);
  if (!superficies.equipe) return null;

  const agora = new Date();
  const janela = { inicio: campanha.inicio, fim: campanha.fim };
  const [participantes, duplas, mentorProfile, assinatura, cicloEventos, ledger, feedbackEnviado] =
    await Promise.all([
      getCampanhaParticipanteProprio(),
      getMinhasDuplas(),
      getMeuMentorProfile(),
      getMinhaAssinaturaTermo(),
      getCicloEventos(),
      getLedgerProprio(campanha.id),
      getFeedbackEnviado(me.id),
    ]);
  const part = (participantes.find((p) => p.campanha_id === campanha.id) ??
    null) as LinhaParticipante | null;

  const mentorDpp = temPapel(me, "mentor_dpp");
  const especialista = temPapel(me, "mentor_especialista");
  const duplasDpp = duplas.filter(
    (dupla) =>
      dupla.trilha !== "especialista" &&
      dupla.mentor?.id === me.id &&
      (dupla.status === "ativa" || dupla.status === "pausada")
  );
  const trilha: TrilhaAdultaCampanha =
    part?.trilha != null
      ? (part.trilha as TrilhaAdultaCampanha)
      : mentorDpp && duplasDpp.length > 0
        ? especialista
          ? "hibrido_com_dupla"
          : "mentor_com_dupla"
        : mentorDpp
          ? "mentor_sem_dupla"
          : "especialista";

  const grade = especialista
    ? await getMinhaGrade().catch(() => [])
    : [];

  const base = {
    acessoOnboarding: Boolean(me.onboarded_em),
    termoAssinado: assinatura?.status === "assinado",
    perfilCompleto: Boolean(me.cadastro_confirmado_em),
  };

  const comDupla = trilha === "mentor_com_dupla" || trilha === "hibrido_com_dupla";

  // Estoque S0: a prévia autorizada devolve os números ainda regularizáveis
  // por dupla; resolvidos = s0 congelado menos o que resta regularizar. Fora
  // da janela a prévia falha por regra do banco — a marca alta do ledger
  // cobre a exibição pós-campanha.
  let s0Total = part?.s0 ?? 0;
  let resolvidosAtual = 0;
  let previaDisponivel = false;
  const previasPorDupla = new Map<string, { numeros: number[]; quantidade: number; s0: number }>();
  if (part && comDupla) {
    let somaS0 = 0;
    const previas = await Promise.all(
      duplasDpp.map(async (dupla) => {
        try {
          return { duplaId: dupla.id, previa: await getCampanhaAnistiaPrevia(dupla.id) };
        } catch {
          // fora da janela ou sem elegibilidade: o ledger segura a exibição
          return { duplaId: dupla.id, previa: null };
        }
      })
    );
    for (const { duplaId, previa } of previas) {
      if (previa) {
        previaDisponivel = true;
        somaS0 += previa.s0 ?? 0;
        resolvidosAtual += Math.max(0, (previa.s0 ?? 0) - (previa.quantidade ?? 0));
        previasPorDupla.set(duplaId, {
          numeros: (previa.numeros ?? []).map(Number),
          quantidade: previa.quantidade ?? 0,
          s0: previa.s0 ?? 0,
        });
      }
    }
    if (previaDisponivel && somaS0 > 0) s0Total = somaS0;
  }

  const chavesLedger = new Set(ledger.map((c) => c.chave));
  const estoque = {
    s0: s0Total,
    resolvidosAtual,
    maiorResolvidos: Math.max(resolvidosAtual, marcoInferidoDoLedger(chavesLedger, s0Total)),
  };

  const temDividaAtual = duplasDpp.some(
    (dupla) => devidosDaDupla(dupla, cicloEventos, agora).length > 0
  );

  const eventosHabito = eventosHabitoDeDuplas(duplasDpp, me.id);
  const excecaoConcedida = part != null && participantes.length > 0 && kitViaExcecao(part);

  const kitPadrao = estadoKitPadraoAdulto(base);
  const kitCompleto = estadoKitCompletoAdulto(
    comDupla
      ? {
          trilha: trilha as "mentor_com_dupla" | "hibrido_com_dupla",
          base,
          estoque,
          temDividaAtual,
          excecaoConcedida,
        }
      : trilha === "especialista"
        ? {
            trilha: "especialista",
            base,
            gradeEspecialistaPreenchida: grade.length > 0,
            excecaoConcedida,
          }
        : { trilha: "mentor_sem_dupla", base, excecaoConcedida }
  );

  const overlayNumeros = duplasDpp.flatMap((dupla) => dupla.regularizacao?.numeros ?? []);
  const espera = esperaDeLinha(
    part,
    agora,
    janela,
    kitCompleto.completo,
    overlayNumeros.length > 0 || part?.kit_completo_pendente_desde != null
  );

  const derivados = derivarCreditosAdulto({
    trilha,
    base,
    estoque,
    eventosHabito,
    papel: {
      disponibilidadePreenchida: jsonTemCelulas(mentorProfile?.disponibilidade),
      gradeEspecialistaPreenchida: grade.length > 0,
      feedbackEnviado,
    },
    janela,
  });
  const pontos = resumoPontos(derivados, ledger, tetoDaTrilha(trilha));

  const duplaComElegiveis = duplasDpp.find(
    (dupla) => (previasPorDupla.get(dupla.id)?.quantidade ?? 0) > 0
  );
  const acoes = new Map<string, { rotulo: string; href: string }>([
    ["base:termo", { rotulo: "Assinar o termo", href: "/assinar" }],
    ["base:perfil", { rotulo: "Completar o perfil", href: "/perfil" }],
    ["divida:sem_divida_atual", { rotulo: "Ver a agenda", href: "/agenda" }],
    ["papel:grade_especialista", { rotulo: "Preencher a grade", href: "/perfil" }],
  ]);
  if (duplaComElegiveis) {
    acoes.set("estoque:zerado", {
      rotulo: "Regularizar o período",
      href: `/campanha/anistia/${duplaComElegiveis.id}`,
    });
  }

  const catalogo = new Map(acoesDaTrilha(trilha).map((acao) => [acao.chave, acao]));
  const checklistBase = kitPadrao.requisitos.map((requisito) =>
    itemDeRequisito(requisito, acoes, catalogo.get(requisito.chave)?.pontos)
  );
  const checklistCompleto = kitCompleto.requisitos
    .filter((requisito) => !checklistBase.some((item) => item.chave === requisito.chave))
    .map((requisito) => itemDeRequisito(requisito, acoes));

  const creditosHabito = pontos.creditos?.filter((c) => c.chave.startsWith("habito:")) ?? [];
  const checklistHabito: ItemChecklistCampanhaVM[] = comDupla
    ? [
        {
          chave: "habito:registro_em_dia",
          titulo: "Registrar encontro em até 24 horas",
          cumprido: creditosHabito.length >= 4,
          obrigatorioKit: false,
          pontos: 40,
          nota: `${creditosHabito.length} de 4 registros em dia na edição`,
          acao: { rotulo: "Ver a agenda", href: "/agenda" },
        },
      ]
    : [];

  const contagens = duplasDpp.reduce(
    (acc, dupla) => {
      const c = contagensResolucaoDaDupla(dupla, cicloEventos, agora);
      return {
        realizadosComRegistro: acc.realizadosComRegistro + c.realizadosComRegistro,
        resolvidosPorPlano: acc.resolvidosPorPlano + c.resolvidosPlano,
        regularizadosPorResumo: acc.regularizadosPorResumo + c.regularizados,
      };
    },
    { realizadosComRegistro: 0, resolvidosPorPlano: 0, regularizadosPorResumo: 0 }
  );

  const primeiroFaltantePadrao = kitPadrao.requisitos.find((r) => !r.cumprido);
  const primeiroPassoFaltante =
    primeiroFaltantePadrao ?? kitCompleto.requisitos.find((r) => !r.cumprido);
  const acaoProxima = primeiroPassoFaltante ? acoes.get(primeiroPassoFaltante.chave) : undefined;
  const pontosProximoPasso = primeiroPassoFaltante
    ? catalogo.get(primeiroPassoFaltante.chave)?.pontos
    : undefined;
  const kitAlvoProximoPasso = primeiroFaltantePadrao ? "Kit padrão" : "Kit completo";

  const fase = faseDaCampanha(campanha, part != null, agora);
  const encerrada = fase === "encerrada";

  const vm: PaginaCampanhaAdultoVM = {
    resumo: {
      tituloCampanha: "Deixa em dia",
      fase,
      janela,
      trilha,
      pontos,
      kitPadrao,
      kitCompleto,
      esperaKitCompleto: espera,
      revisaoPosTrava:
        part?.kit_completo_em != null && part.entrega_status === "bloqueada",
      kitPadraoTravadoEm: part?.kit_padrao_em ?? null,
      kitCompletoTravadoEm: part?.kit_completo_em ?? null,
      entrega: mapEntrega(part?.entrega_status ?? null, part?.entregue_em ?? null),
      proximoPasso:
        fase === "ativa" && acaoProxima
          ? {
              ...acaoProxima,
              detalhe: detalheProximoPasso(
                acaoProxima.rotulo,
                primeiroPassoFaltante?.titulo,
                pontosProximoPasso,
                kitAlvoProximoPasso
              ),
            }
          : null,
      acaoRegularizacao:
        fase === "ativa" && duplaComElegiveis
          ? {
              rotulo: "Regularizar o período",
              href: `/campanha/anistia/${duplaComElegiveis.id}`,
            }
          : null,
      hrefDetalhes: "/campanha",
      motivoInelegivel:
        fase === "inelegivel"
          ? "Você acompanha a campanha junto com sua equipe, sem trilha individual de brindes."
          : null,
      duplasAtivas: duplasDpp.length,
      pendenciasS0Restantes: Math.max(0, s0Total - resolvidosAtual),
      passosRegularizados: overlayNumeros.length,
    },
    checklistBase,
    checklistCompleto,
    checklistHabito,
    resumoEncontros: comDupla ? contagens : null,
    feedbackFinal: {
      disponivel: encerrada || fase === "ativa",
      enviado: feedbackEnviado,
      pontos: 5,
    },
    notaEstoque: NOTA_ESTOQUE_PADRAO,
  };

  return { vm, estudio3d: superficies.estudio3d, campanhaEncerrada: encerrada };
}

function kitViaExcecao(part: LinhaParticipante): boolean {
  return (part as { kit_completo_via?: string | null }).kit_completo_via === "excecao";
}

export type DadosPaginaJovem = {
  vm: PaginaCampanhaJovemVM;
  estudio3d: boolean;
};

/** Tabela de ação da régua de encontros do jovem: ele nunca recebe o wizard
 *  de regularização. Só há CTA quando a âncora real da agenda oferece um gesto
 *  dele; pendência de registro/regularização do adulto fica sem CTA. */
export function acaoPassosKitCompletoJovem(input: {
  planoStatus: string | null;
  podeCombinarPlano: boolean;
}): { rotulo: string; href: string } | null {
  if (input.planoStatus === "contestado") {
    return { rotulo: "Combinar novo plano", href: "/jovem/agenda#plano" };
  }
  if (
    input.planoStatus != null &&
    ["proposto", "aceito", "ativo"].includes(input.planoStatus)
  ) {
    return { rotulo: "Ver plano combinado", href: "/jovem/agenda#plano" };
  }
  if (input.podeCombinarPlano) {
    return { rotulo: "Combinar o plano", href: "/jovem/agenda#plano" };
  }
  return null;
}

/** Link do termo pendente do próprio jovem: quando a view expõe o token,
 *  o CTA abre a assinatura direto; sem token (ou quando a pendência é do
 *  responsável) a home continua sendo o destino honesto. */
export function hrefDocumentoProprioJovem(
  assinaturas: Pick<JovemAssinatura, "slug" | "status" | "token">[]
): string {
  const pendente = assinaturas.find(
    (doc) =>
      doc.slug === "termo-mentorando" &&
      doc.status === "pendente" &&
      typeof doc.token === "string" &&
      doc.token.length > 0
  );
  return pendente?.token ? `/assinar/${pendente.token}` : "/jovem#docs-titulo";
}

/** Monta o VM real da superfície do jovem. Nenhuma leitura usa service
 *  role: as views jovem_* e a RLS recortam o próprio mentorado. */
export async function getDadosPaginaCampanhaJovem(): Promise<DadosPaginaJovem | null> {
  const me = await getMe();
  if (!me) return null;
  const campanha = await getCampanhaAtual();
  if (!campanha) return null;
  const superficies = superficiesDe(campanha);
  if (!superficies.jovem) return null;

  const agora = new Date();
  const janela = { inicio: campanha.inicio, fim: campanha.fim };
  const [
    participantes,
    perfil,
    duplas,
    encontros,
    assinaturas,
    avaliacoes,
    ledger,
    feedbackEnviado,
    jornada,
    recessosJovem,
    planoJovem,
    cicloEventos,
  ] = await Promise.all([
    getCampanhaParticipanteProprio(),
    getJovemPerfil(),
    getJovemDuplas(),
    getJovemEncontros(),
    getJovemAssinaturas(),
    getJovemAvaliacoes(),
    getLedgerProprio(campanha.id),
    getFeedbackEnviado(me.id),
    getJovemJornada().catch(() => null),
    getJovemRecessos(),
    getJovemPlano().catch(() => null),
    getCicloEventos().catch(() => []),
  ]);
  const part = (participantes.find((p) => p.campanha_id === campanha.id) ??
    null) as LinhaParticipante | null;

  const assinado = (slug: string) =>
    assinaturas.some((doc) => doc.slug === slug && doc.status === "assinado");
  const autorizacaoPendente = assinaturas.some(
    (doc) => doc.slug === "autorizacao-responsavel" && doc.status === "pendente"
  );

  const realizadoNaJanela = encontros.filter((encontro) => {
    if (encontro.status !== "realizado") return false;
    const data = (encontro.realizado_em ?? encontro.data_hora ?? "").slice(0, 10);
    return data >= janela.inicio && data <= janela.fim;
  });
  const numerosRealizados = [
    ...new Set(
      encontros
        .filter((encontro) => encontro.status === "realizado")
        .map((encontro) => Number(encontro.numero))
    ),
  ];

  const overlayOperacional = [
    ...new Set(
      duplas.flatMap(
        (dupla) =>
          (dupla as { regularizacao?: { numeros: number[] } | null }).regularizacao?.numeros ?? []
      )
    ),
  ];
  const rematchKit: number[] = [];
  if (part) {
    const coberturas = await Promise.all(
      duplas.map(async (dupla) => {
        try {
          return await getNumerosRematchKitJovem({
            campanhaId: campanha.id,
            profileId: me.id,
            duplaId: dupla.id as string,
          });
        } catch {
          // sem cobertura aprovada: o helper devolve vazio, falha não bloqueia a página
          return [];
        }
      })
    );
    rematchKit.push(...coberturas.flat());
  }
  const esperados = esperadosKitCompletoJovem({
    eventos: cicloEventos,
    duplas,
    agora,
  });
  const progresso = progressoKitCompletoJovemDeCoberturas({
    esperados,
    numerosRealizados,
    numerosRegularizadosOperacionais: overlayOperacional,
    numerosRematchComEfeitoKit: rematchKit,
  });

  const duplaDpp =
    duplas.find((dupla) => dupla.status === "ativa" && dupla.trilha !== "especialista") ??
    null;
  const regularizacaoDpp =
    (duplaDpp as (typeof duplaDpp & {
      regularizacao?: { numeros: number[]; anulada_em?: string | null } | null;
    }) | null)?.regularizacao ?? null;
  const podeCombinarPlano = mostrarCombinarPlanoJovem({
    dupla: duplaDpp,
    jornada,
    encontros,
    recessos: recessosJovem,
    regularizacao: regularizacaoDpp,
    hoje: agora,
  });
  const acaoPassosKit = acaoPassosKitCompletoJovem({
    planoStatus: planoJovem?.status ?? null,
    podeCombinarPlano,
  });

  const fatos = {
    onboardingConcluido: Boolean(me.onboarded_em),
    disponibilidadePreenchida: !disponibilidadeVazia(perfil?.disponibilidade as never),
    termoProprioAssinado: assinado("termo-mentorando"),
    autorizacaoResponsavelPendente: autorizacaoPendente,
    existeEncontroAvaliavel: realizadoNaJanela.length > 0,
    avaliacaoEnviada: avaliacoes.length > 0,
    feedbackEnviado,
  };

  const kitPadrao = estadoKitPadraoJovem(fatos);
  const kitCompleto = estadoKitCompletoJovem({
    fatos,
    encontros: {
      esperados,
      numerosRealizados,
      numerosRegularizados: [...overlayOperacional, ...rematchKit],
    },
  });
  const espera = esperaDeLinha(
    part,
    agora,
    janela,
    kitCompleto.completo,
    overlayOperacional.length > 0 || part?.kit_completo_pendente_desde != null
  );

  const derivados = derivarCreditosJovem(fatos);
  const teto = tetoDaTrilha("jovem", { temEncontroAvaliavel: fatos.existeEncontroAvaliavel });
  const pontos = resumoPontos(derivados, ledger, teto);

  const acoesJovem = new Map<string, { rotulo: string; href: string }>([
    ["jovem:disponibilidade", { rotulo: "Preencher disponibilidade", href: "/jovem/perfil" }],
    ["jovem:documento_proprio", { rotulo: "Assinar o documento", href: hrefDocumentoProprioJovem(assinaturas) }],
    ["jovem:avaliacao_encontro", { rotulo: "Avaliar o encontro", href: "/jovem" }],
  ]);

  const itensDe = (requisitos: typeof kitPadrao.requisitos, pontosPorChave: Record<string, number>) =>
    requisitos.map((requisito) => {
      const acao = !requisito.cumprido ? acoesJovem.get(requisito.chave) : undefined;
      return {
        chave: requisito.chave,
        titulo: requisito.titulo.charAt(0).toUpperCase() + requisito.titulo.slice(1),
        cumprido: requisito.cumprido,
        obrigatorioKit: true,
        pontos: pontosPorChave[requisito.chave],
        acao: acao ?? null,
        nota: requisito.detalhe ?? null,
      } satisfies ItemChecklistCampanhaVM;
    });

  const pontosBase = { "jovem:onboarding": 20, "jovem:disponibilidade": 15, "jovem:documento_proprio": 20 };
  const checklistKitPadrao = itensDe(kitPadrao.requisitos, pontosBase);
  const checklistKitCompleto = kitCompleto.requisitos
    .filter((requisito) => requisito.chave === "jovem:encontros_esperados_menos_um")
    .map((requisito) => ({
      chave: requisito.chave,
      titulo: progresso.elegivel
        ? `Seu caminho até ${progresso.meta === 1 ? "1 passo" : `${progresso.meta} passos`}`
        : "Sua régua de encontros",
      cumprido: requisito.cumprido,
      obrigatorioKit: true,
      acao: requisito.cumprido || !progresso.elegivel ? null : acaoPassosKit,
      nota: requisito.detalhe ?? null,
    }) satisfies ItemChecklistCampanhaVM);

  const checklistParticipacao: ItemChecklistCampanhaVM[] = [
    {
      chave: "jovem:avaliacao_encontro",
      titulo: "Avaliar o primeiro encontro da janela",
      cumprido: fatos.avaliacaoEnviada,
      obrigatorioKit: false,
      pontos: 10,
      naoAplicavel: !fatos.existeEncontroAvaliavel,
      acao:
        fatos.existeEncontroAvaliavel && !fatos.avaliacaoEnviada
          ? { rotulo: "Avaliar o encontro", href: "/jovem" }
          : null,
    },
    {
      chave: "jovem:feedback",
      titulo: "Enviar o feedback final",
      cumprido: fatos.feedbackEnviado,
      obrigatorioKit: false,
      pontos: 5,
    },
  ];

  const primeiroPasso =
    kitPadrao.requisitos.find((r) => !r.cumprido) ?? null;
  const acaoProxima = primeiroPasso ? acoesJovem.get(primeiroPasso.chave) : undefined;
  const catalogoJovem = new Map(
    acoesDaTrilha("jovem", { temEncontroAvaliavel: fatos.existeEncontroAvaliavel }).map(
      (acao) => [acao.chave, acao]
    )
  );
  const pontosProximoPasso = primeiroPasso
    ? catalogoJovem.get(primeiroPasso.chave)?.pontos
    : undefined;

  const fase = faseDaCampanha(campanha, part != null, agora);

  const vm: PaginaCampanhaJovemVM = {
    resumo: {
      tituloCampanha: "Deixa em dia",
      fase,
      janela,
      pontos,
      temEncontroAvaliavel: fatos.existeEncontroAvaliavel,
      kitPadrao,
      kitCompleto,
      esperaKitCompleto: espera,
      progressoKitCompleto: progresso,
      kitPadraoTravadoEm: part?.kit_padrao_em ?? null,
      kitCompletoTravadoEm: part?.kit_completo_em ?? null,
      revisaoPosTrava:
        part?.kit_completo_em != null && part.entrega_status === "bloqueada",
      autorizacaoResponsavelPendente: autorizacaoPendente,
      entrega: mapEntrega(part?.entrega_status ?? null, part?.entregue_em ?? null),
      proximoPasso:
        fase === "ativa" && acaoProxima
          ? {
              ...acaoProxima,
              detalhe: detalheProximoPasso(
                acaoProxima.rotulo,
                primeiroPasso?.titulo,
                pontosProximoPasso,
                "Kit padrão"
              ),
            }
          : null,
      hrefDetalhes: "/jovem/campanha",
      motivoInelegivel:
        fase === "inelegivel"
          ? "Esta edição não tem uma trilha de brindes para você."
          : null,
    },
    checklistKitPadrao,
    checklistKitCompleto,
    checklistParticipacao,
    hrefAutorizacaoResponsavel: autorizacaoPendente ? "/jovem#docs-titulo" : null,
    notaEstoque: NOTA_ESTOQUE_PADRAO,
  };

  return { vm, estudio3d: superficies.estudio3d };
}

export type BloqueioAnulacaoWizard = AnulacaoRegularizacaoCampanha;

export type DadosWizardRegularizacao = {
  duplaId: string;
  duplaRotulo: string;
  turmaNome: string;
  passos: PassoElegivelRegularizacao[];
  dataInicioCampanha: string;
  bloqueadoPorAnulacao: BloqueioAnulacaoWizard | null;
};

/** Dados reais do wizard de regularização: os números elegíveis vêm da
 *  prévia autorizada do banco, nunca de seleção do cliente. */
export async function getDadosWizardRegularizacao(
  duplaId: string
): Promise<DadosWizardRegularizacao | null> {
  const me = await getMe();
  if (!me) return null;
  const campanha = await getCampanhaAtual();
  if (!campanha || !campanha.ativa) return null;
  const dupla = await getDupla(duplaId).catch(() => null);
  if (!dupla) return null;
  const souMentor = dupla.mentor?.id === me.id;
  const coordenacao = me.role === "coordenacao";
  if (!souMentor && !coordenacao) return null;

  let previa: { numeros: number[]; quantidade: number; s0: number } | null = null;
  let bloqueadoPorAnulacao: BloqueioAnulacaoWizard | null = null;
  try {
    const [bruta, statusAnistia] = await Promise.all([
      getCampanhaAnistiaPrevia(duplaId),
      getCampanhaAnistiaStatus(duplaId),
    ]);
    if (bruta) {
      previa = {
        numeros: (bruta.numeros ?? []).map(Number),
        quantidade: bruta.quantidade ?? 0,
        s0: bruta.s0 ?? 0,
      };
    }
    bloqueadoPorAnulacao =
      statusAnistia.status === "anulada"
        ? { anuladaEm: statusAnistia.anuladaEm, observacao: null }
        : null;
  } catch {
    return null;
  }
  if (!previa) return null;

  const cicloEventos = await getCicloEventos();
  const passosOficiais = cicloEventos.filter(
    (evento) =>
      evento.cronograma_id === dupla.cronograma_id &&
      evento.tipo === "encontro" &&
      evento.numero != null
  );
  const dataPorNumero = new Map(passosOficiais.map((evento) => [evento.numero, evento.data]));
  const agora = new Date();
  const devidos = devidosDaDupla(dupla, cicloEventos, agora);
  const tipoPorNumero = new Map(devidos.map((devido) => [devido.numero, devido.tipo]));
  const encontroPorNumero = new Map(
    (dupla.encontros ?? []).map((encontro) => [Number(encontro.numero), encontro])
  );
  const agendamentoVivoDe = (numero: number) => {
    const encontro = encontroPorNumero.get(numero);
    if (
      !encontro ||
      (encontro.status !== "agendado" && encontro.status !== "remarcado") ||
      !encontro.data_hora ||
      new Date(encontro.data_hora).getTime() < agora.getTime()
    )
      return null;
    return encontro;
  };
  const realizados = new Set(
    (dupla.encontros ?? [])
      .filter((encontro) => encontro.status === "realizado")
      .map((encontro) => Number(encontro.numero))
  );
  const jaRegularizados = new Set(dupla.regularizacao?.numeros ?? []);

  const situacaoDe = (numero: number): PassoElegivelRegularizacao["situacao"] => {
    const tipo = tipoPorNumero.get(numero);
    if (tipo === "pendencia_registro") return "sem_registro";
    if (tipo === "limbo") return "agendado_vencido";
    // O tipo "atraso" mede a dívida do calendário, não a agenda real da
    // dupla: um agendamento solto futuro não quita a dívida congelada, mas
    // também não pode ser rotulado como inexistente.
    if (agendamentoVivoDe(numero)) return "agendado";
    return "sem_agendamento";
  };

  const passos: PassoElegivelRegularizacao[] = previa.numeros
    .sort((a, b) => a - b)
    .map((numero) => ({
      numero,
      tituloGuia: `Encontro ${numero}`,
      semanaSugerida: dataPorNumero.get(numero) ?? "",
      situacao: situacaoDe(numero),
      agendadoPara: agendamentoVivoDe(numero)?.data_hora ?? null,
      realizadoFactual: realizados.has(numero),
      jaRegularizado: jaRegularizados.has(numero),
    }));

  const turmaBruta = dupla.turma?.trim() ?? "";
  const turmaNome = turmaBruta
    ? /^\d+$/.test(turmaBruta)
      ? `Turma ${turmaBruta}`
      : turmaLonga(turmaBruta)
    : "";

  return {
    duplaId,
    duplaRotulo: dupla.mentorado?.nome ?? "Sua dupla",
    turmaNome,
    passos,
    dataInicioCampanha: campanha.inicio,
    bloqueadoPorAnulacao,
  };
}
