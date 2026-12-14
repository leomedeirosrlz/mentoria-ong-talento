import {
  TETOS_CALCULADOS,
  avaliarEsperaKit,
  calcularProgressoKitCompletoJovem,
  estadoKitCompletoAdulto,
  estadoKitCompletoJovem,
  estadoKitPadraoAdulto,
  estadoKitPadraoJovem,
  type JanelaCampanha,
} from "@/lib/campanha";
import type {
  PaginaCampanhaAdultoVM,
  PaginaCampanhaJovemVM,
  PainelCoordenacaoVM,
  PassoElegivelRegularizacao,
  ResumoCampanhaAdultoVM,
  ResumoCampanhaJovemVM,
} from "./tipos";
import { NOTA_ESTOQUE_PADRAO } from "./formatadores";

/** Dados ilustrativos (fixtures) para testes unitários/SSR e pré-visualização
 *  da camada presentacional pura da campanha 031. Não representam registros reais. */
export const EXEMPLO_JANELA: JanelaCampanha = {
  inicio: "2026-12-01",
  fim: "2026-12-20",
};

export const EXEMPLO_AGORA = new Date("2026-12-08T15:00:00-03:00");
export const EXEMPLO_AGORA_ISO = EXEMPLO_AGORA.toISOString();

const BASE_PENDENTE = {
  acessoOnboarding: true,
  termoAssinado: false,
  perfilCompleto: true,
};

const BASE_COMPLETA = {
  acessoOnboarding: true,
  termoAssinado: true,
  perfilCompleto: true,
};

export const EXEMPLO_ADULTO_PENDENCIAS: ResumoCampanhaAdultoVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  trilha: "mentor_com_dupla",
  pontos: {
    total: 85,
    consolidados: 65,
    aConsolidar: 20,
    teto: TETOS_CALCULADOS.mentor_com_dupla,
  },
  kitPadrao: estadoKitPadraoAdulto(BASE_PENDENTE),
  kitCompleto: estadoKitCompletoAdulto({
    trilha: "mentor_com_dupla",
    base: BASE_PENDENTE,
    estoque: { s0: 4, resolvidosAtual: 1, maiorResolvidos: 1 },
    temDividaAtual: false,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: false,
    temRegularizacaoViva: false,
  }),
  entrega: { status: "nao_aplicavel" },
  proximoPasso: {
    rotulo: "Assinar termo",
    href: "/assinar",
    detalhe: "Conclui a base para o kit padrão.",
  },
  acaoRegularizacao: {
    rotulo: "Regularizar pendências",
    href: "/campanha/anistia/dupla-exemplo-1",
    detalhe: "3 passos do início da campanha",
  },
  hrefDetalhes: "/campanha",
  passosAbsorvidos: ["Termo de adesão"],
  duplasAtivas: 2,
  pendenciasS0Restantes: 3,
  passosRegularizados: 0,
};

export const EXEMPLO_ADULTO_PADRAO_GARANTIDO: ResumoCampanhaAdultoVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  trilha: "mentor_com_dupla",
  pontos: {
    total: 105,
    consolidados: 95,
    aConsolidar: 10,
    teto: TETOS_CALCULADOS.mentor_com_dupla,
  },
  kitPadrao: estadoKitPadraoAdulto(BASE_COMPLETA),
  kitCompleto: estadoKitCompletoAdulto({
    trilha: "mentor_com_dupla",
    base: BASE_COMPLETA,
    estoque: { s0: 3, resolvidosAtual: 1, maiorResolvidos: 1 },
    temDividaAtual: false,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: false,
    temRegularizacaoViva: true,
    pendenteDesde: new Date("2026-12-07T18:00:00-03:00"),
  }),
  kitPadraoTravadoEm: "2026-12-03T06:00:00-03:00",
  entrega: { status: "aguardando_combinado" },
  proximoPasso: {
    rotulo: "Regularizar 2 passos",
    href: "/campanha/anistia/dupla-exemplo-1",
    detalhe: "Inclui o copo de fibra de bambu no kit completo.",
  },
  hrefDetalhes: "/campanha",
  duplasAtivas: 1,
  pendenciasS0Restantes: 2,
  passosRegularizados: 1,
};

export const EXEMPLO_ADULTO_ESPERA_72H: ResumoCampanhaAdultoVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  trilha: "mentor_com_dupla",
  pontos: {
    total: 145,
    consolidados: 125,
    aConsolidar: 20,
    teto: TETOS_CALCULADOS.mentor_com_dupla,
  },
  kitPadrao: estadoKitPadraoAdulto(BASE_COMPLETA),
  kitCompleto: estadoKitCompletoAdulto({
    trilha: "mentor_com_dupla",
    base: BASE_COMPLETA,
    estoque: { s0: 3, resolvidosAtual: 3, maiorResolvidos: 3 },
    temDividaAtual: false,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: true,
    temRegularizacaoViva: true,
    pendenteDesde: new Date("2026-12-07T15:00:00-03:00"),
  }),
  kitPadraoTravadoEm: "2026-12-03T06:00:00-03:00",
  entrega: { status: "aguardando_combinado" },
  hrefDetalhes: "/campanha",
  duplasAtivas: 1,
  pendenciasS0Restantes: 0,
  passosRegularizados: 3,
};

export const EXEMPLO_ADULTO_EM_REVISAO: ResumoCampanhaAdultoVM = {
  ...EXEMPLO_ADULTO_ESPERA_72H,
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: true,
    temRegularizacaoViva: true,
    pendenteDesde: new Date("2026-12-07T15:00:00-03:00"),
    contestacao: {
      criadaEm: new Date("2026-12-08T09:00:00-03:00"),
      desfecho: null,
    },
  }),
};

export const EXEMPLO_ADULTO_TRAVADO: ResumoCampanhaAdultoVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  trilha: "hibrido_com_dupla",
  pontos: {
    total: 175,
    consolidados: 175,
    aConsolidar: 0,
    teto: TETOS_CALCULADOS.hibrido_com_dupla,
  },
  kitPadrao: estadoKitPadraoAdulto(BASE_COMPLETA),
  kitCompleto: estadoKitCompletoAdulto({
    trilha: "hibrido_com_dupla",
    base: BASE_COMPLETA,
    gradeEspecialistaPreenchida: true,
    estoque: { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 },
    temDividaAtual: false,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: true,
    kitCompletoEm: new Date("2026-12-05T06:00:00-03:00"),
    temRegularizacaoViva: false,
  }),
  kitPadraoTravadoEm: "2026-12-02T06:00:00-03:00",
  kitCompletoTravadoEm: "2026-12-05T06:00:00-03:00",
  entrega: {
    status: "combinada",
    dataEm: "2026-12-18",
    observacao: "Retirada combinada no encontro de fechamento.",
  },
  hrefDetalhes: "/campanha",
  duplasAtivas: 2,
  pendenciasS0Restantes: 0,
  passosRegularizados: 0,
};

export const EXEMPLO_ADULTO_REVISAO_POS_TRAVA: ResumoCampanhaAdultoVM = {
  ...EXEMPLO_ADULTO_TRAVADO,
  revisaoPosTrava: true,
  entrega: { status: "bloqueada_revisao" },
};

export const EXEMPLO_ADULTO_ENCERRADA: ResumoCampanhaAdultoVM = {
  ...EXEMPLO_ADULTO_TRAVADO,
  fase: "encerrada",
  entrega: {
    status: "entregue",
    dataEm: "2026-12-22",
    registradaPor: "Marina Duarte",
    observacao: "Entregue presencialmente no evento da turma.",
  },
};

export const EXEMPLO_ADULTO_SEM_DUPLA: ResumoCampanhaAdultoVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  trilha: "mentor_sem_dupla",
  pontos: {
    total: 80,
    consolidados: 80,
    aConsolidar: 0,
    teto: TETOS_CALCULADOS.mentor_sem_dupla,
  },
  kitPadrao: estadoKitPadraoAdulto(BASE_COMPLETA),
  kitCompleto: estadoKitCompletoAdulto({
    trilha: "mentor_sem_dupla",
    base: BASE_COMPLETA,
    excecaoConcedida: false,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: false,
    temRegularizacaoViva: false,
  }),
  kitPadraoTravadoEm: "2026-12-03T06:00:00-03:00",
  entrega: { status: "aguardando_combinado" },
  hrefDetalhes: "/campanha",
  duplasAtivas: 0,
};

export const EXEMPLO_ADULTO_INELEGIVEL: ResumoCampanhaAdultoVM = {
  ...EXEMPLO_ADULTO_SEM_DUPLA,
  fase: "inelegivel",
  motivoInelegivel: "Seu papel atual acompanha a campanha pelo painel da coordenação.",
};

const FATOS_JOVEM_70_PENDENTE = {
  onboardingConcluido: true,
  disponibilidadePreenchida: true,
  termoProprioAssinado: false,
  autorizacaoResponsavelPendente: true,
  existeEncontroAvaliavel: true,
  avaliacaoEnviada: true,
  feedbackEnviado: false,
} as const;

const ENCONTROS_JOVEM_70_PENDENTE = {
  esperados: 17,
  numerosRealizados: [1, 2, 3, 4],
  numerosRegularizados: [5, 6, 7, 8, 9, 10, 11, 12],
} as const;

const FATOS_JOVEM_60_CONQUISTA = {
  onboardingConcluido: true,
  disponibilidadePreenchida: true,
  termoProprioAssinado: true,
  existeEncontroAvaliavel: false,
  avaliacaoEnviada: false,
  feedbackEnviado: false,
} as const;

const ENCONTROS_JOVEM_60_CONQUISTA = {
  esperados: 17,
  numerosRealizados: [1, 2, 3, 4],
  numerosRegularizados: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
} as const;

export const EXEMPLO_JOVEM_70_PENDENTE: ResumoCampanhaJovemVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  pontos: {
    total: 45,
    consolidados: 35,
    aConsolidar: 10,
    teto: TETOS_CALCULADOS.jovem_com_avaliacao,
  },
  temEncontroAvaliavel: true,
  kitPadrao: estadoKitPadraoJovem(FATOS_JOVEM_70_PENDENTE),
  kitCompleto: estadoKitCompletoJovem({
    fatos: FATOS_JOVEM_70_PENDENTE,
    encontros: ENCONTROS_JOVEM_70_PENDENTE,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: false,
    temRegularizacaoViva: true,
    pendenteDesde: new Date("2026-12-07T15:00:00-03:00"),
  }),
  progressoKitCompleto: calcularProgressoKitCompletoJovem(ENCONTROS_JOVEM_70_PENDENTE),
  autorizacaoResponsavelPendente: true,
  entrega: { status: "nao_aplicavel" },
  proximoPasso: {
    rotulo: "Assinar meu termo",
    href: "/jovem#docs-titulo",
    detalhe: "Último passo próprio; o envio também aguarda a assinatura do responsável.",
  },
  hrefDetalhes: "/jovem/campanha",
};

export const EXEMPLO_JOVEM_60_CONQUISTA: ResumoCampanhaJovemVM = {
  tituloCampanha: "Deixa em dia",
  fase: "ativa",
  janela: EXEMPLO_JANELA,
  pontos: {
    total: 55,
    consolidados: 55,
    aConsolidar: 0,
    teto: TETOS_CALCULADOS.jovem_sem_avaliacao,
  },
  temEncontroAvaliavel: false,
  kitPadrao: estadoKitPadraoJovem(FATOS_JOVEM_60_CONQUISTA),
  kitCompleto: estadoKitCompletoJovem({
    fatos: FATOS_JOVEM_60_CONQUISTA,
    encontros: ENCONTROS_JOVEM_60_CONQUISTA,
  }),
  esperaKitCompleto: avaliarEsperaKit({
    agora: EXEMPLO_AGORA,
    janela: EXEMPLO_JANELA,
    requisitosCumpridos: true,
    kitCompletoEm: new Date("2026-12-06T06:00:00-03:00"),
    temRegularizacaoViva: true,
    pendenteDesde: new Date("2026-12-03T06:00:00-03:00"),
  }),
  progressoKitCompleto: calcularProgressoKitCompletoJovem(ENCONTROS_JOVEM_60_CONQUISTA),
  kitPadraoTravadoEm: "2026-12-02T06:00:00-03:00",
  kitCompletoTravadoEm: "2026-12-06T06:00:00-03:00",
  entrega: { status: "aguardando_combinado" },
  hrefDetalhes: "/jovem/campanha",
};

export const EXEMPLO_JOVEM_ENCERRADA: ResumoCampanhaJovemVM = {
  ...EXEMPLO_JOVEM_60_CONQUISTA,
  fase: "encerrada",
  entrega: {
    status: "entregue",
    dataEm: "2026-12-21",
    observacao: "Entregue com a equipe do programa.",
  },
};

export const EXEMPLO_PASSOS_REGULARIZACAO: readonly PassoElegivelRegularizacao[] = [
  {
    numero: 1,
    tituloGuia: "Contrato de mentoria e vínculo",
    semanaSugerida: "06/10 a 12/10",
    situacao: "sem_registro",
    realizadoFactual: true,
  },
  {
    numero: 2,
    tituloGuia: "Construindo metas",
    semanaSugerida: "13/10 a 19/10",
    situacao: "agendado_vencido",
    instrumentosRelacionados: ["Roda da Vida"],
  },
  {
    numero: 3,
    tituloGuia: "Autonomia e rotina de estudo",
    semanaSugerida: "20/10 a 26/10",
    situacao: "sem_agendamento",
  },
  {
    numero: 4,
    tituloGuia: "Projeto de vida",
    semanaSugerida: "27/10 a 02/11",
    situacao: "sem_registro",
  },
  {
    numero: 5,
    tituloGuia: "Rede de apoio",
    semanaSugerida: "03/11 a 09/11",
    situacao: "nao_aconteceu",
    jaRegularizado: true,
  },
];

export const EXEMPLO_PAGINA_ADULTO: PaginaCampanhaAdultoVM = {
  resumo: EXEMPLO_ADULTO_PADRAO_GARANTIDO,
  checklistBase: [
    {
      chave: "base:acesso_onboarding",
      titulo: "Concluir acesso e onboarding",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 20,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "base:termo",
      titulo: "Assinar o termo de adesão",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 30,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "base:perfil",
      titulo: "Completar o perfil",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 15,
      estadoConsolidacao: "consolidado",
    },
  ],
  checklistCompleto: [
    {
      chave: "estoque:zerado",
      titulo: "Resolver as pendências iniciais da dupla (1 de 3)",
      cumprido: false,
      obrigatorioKit: true,
      pontos: 60,
      estadoConsolidacao: "a_consolidar",
      nota: "Você pode registrar encontros reais, combinar plano ou enviar resumo de regularização.",
      acao: {
        rotulo: "Regularizar 2 passos",
        href: "/campanha/anistia/dupla-exemplo-1",
      },
    },
    {
      chave: "divida:atual",
      titulo: "Manter sem pendências novas após o início",
      cumprido: true,
      obrigatorioKit: true,
      nota: "Encontros devidos após 01/12 seguem o fluxo normal de registro.",
    },
  ],
  checklistHabito: [
    {
      chave: "habito:registro_em_dia",
      titulo: "Registrar encontro em até 24h (agendado 24h antes)",
      cumprido: true,
      obrigatorioKit: false,
      pontos: 10,
      estadoConsolidacao: "a_consolidar",
      nota: "Limite de 1 por dupla ao dia, 2 por semana e 4 na campanha. Prévia confirmada no fechamento diário.",
    },
  ],
  resumoEncontros: {
    realizadosComRegistro: 4,
    resolvidosPorPlano: 1,
    regularizadosPorResumo: 1,
  },
  feedbackFinal: {
    disponivel: true,
    enviado: false,
    pontos: 5,
    href: "/campanha#feedback",
  },
  notaEstoque: NOTA_ESTOQUE_PADRAO,
};

export const EXEMPLO_PAGINA_JOVEM_70: PaginaCampanhaJovemVM = {
  resumo: EXEMPLO_JOVEM_70_PENDENTE,
  checklistKitPadrao: [
    {
      chave: "jovem:onboarding",
      titulo: "Concluir seu onboarding",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 20,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "jovem:disponibilidade",
      titulo: "Preencher quando você pode",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 15,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "jovem:documento_proprio",
      titulo: "Assinar seu termo de participação",
      cumprido: false,
      obrigatorioKit: true,
      pontos: 20,
      acao: {
        rotulo: "Assinar termo",
        href: "/jovem#docs-titulo",
      },
    },
  ],
  checklistKitCompleto: [
    {
      chave: "jovem:encontros_esperados_menos_um",
      titulo: `Seu caminho até os ${EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.meta} passos`,
      cumprido: false,
      obrigatorioKit: true,
      acao: { rotulo: "Combinar o plano", href: "/jovem/agenda#plano" },
      nota: `${EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.texto} · faltam ${EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.meta - Math.min(EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.totalQuitados, EXEMPLO_JOVEM_70_PENDENTE.progressoKitCompleto.meta)}.`,
    },
  ],
  checklistParticipacao: [
    {
      chave: "jovem:avaliacao_encontro",
      titulo: "Avaliar seu primeiro encontro na campanha",
      cumprido: true,
      obrigatorioKit: false,
      pontos: 10,
      estadoConsolidacao: "a_consolidar",
      nota: "Conta pelo envio, nunca pela nota.",
    },
    {
      chave: "jovem:feedback",
      titulo: "Enviar feedback final",
      cumprido: false,
      obrigatorioKit: false,
      pontos: 5,
      nota: "Opcional. Soma pontos na sua trilha sem mudar seu kit.",
    },
  ],
  hrefAutorizacaoResponsavel: "/jovem#docs-titulo",
  notaEstoque: NOTA_ESTOQUE_PADRAO,
};

export const EXEMPLO_PAGINA_JOVEM_60: PaginaCampanhaJovemVM = {
  resumo: EXEMPLO_JOVEM_60_CONQUISTA,
  checklistKitPadrao: [
    {
      chave: "jovem:onboarding",
      titulo: "Concluir seu onboarding",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 20,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "jovem:disponibilidade",
      titulo: "Preencher quando você pode",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 15,
      estadoConsolidacao: "consolidado",
    },
    {
      chave: "jovem:documento_proprio",
      titulo: "Assinar seu termo de participação",
      cumprido: true,
      obrigatorioKit: true,
      pontos: 20,
      estadoConsolidacao: "consolidado",
    },
  ],
  checklistKitCompleto: [
    {
      chave: "jovem:encontros_esperados_menos_um",
      titulo: `Seu caminho até os ${EXEMPLO_JOVEM_60_CONQUISTA.progressoKitCompleto.meta} passos`,
      cumprido: true,
      obrigatorioKit: true,
      nota: `${Math.min(EXEMPLO_JOVEM_60_CONQUISTA.progressoKitCompleto.totalQuitados, EXEMPLO_JOVEM_60_CONQUISTA.progressoKitCompleto.meta)} de ${EXEMPLO_JOVEM_60_CONQUISTA.progressoKitCompleto.meta} · desbloqueado.`,
    },
  ],
  checklistParticipacao: [
    {
      chave: "jovem:avaliacao_encontro",
      titulo: "Avaliar encontro da campanha",
      cumprido: false,
      obrigatorioKit: false,
      naoAplicavel: true,
      nota: "Sem encontro avaliável nesta janela. Item fora do seu total (60 pts).",
    },
    {
      chave: "jovem:feedback",
      titulo: "Enviar feedback final",
      cumprido: false,
      obrigatorioKit: false,
      pontos: 5,
    },
  ],
  notaEstoque: NOTA_ESTOQUE_PADRAO,
};

export const EXEMPLO_PAINEL_COORDENACAO: PainelCoordenacaoVM = {
  tituloCampanha: "Deixa em dia",
  janela: EXEMPLO_JANELA,
  agoraIso: EXEMPLO_AGORA_ISO,
  duplasEmDiaPosD0: 6,
  totalDuplasElegiveis: 10,
  exemplo: true,
  participantes: [
    {
      id: "part-1",
      nome: "Ricardo Tavares",
      papelLabel: "Mentor DPP",
      trilha: "mentor_com_dupla",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      pontosConsolidados: 125,
      pontosAConsolidar: 20,
      tetoPontos: TETOS_CALCULADOS.mentor_com_dupla,
      kitPadraoGarantido: true,
      kitPadraoEm: "2026-12-03",
      kitCompletoEstado: "em_espera_72h",
      realizadosComRegistro: 4,
      resolvidosPorPlano: 1,
      regularizadosPorResumo: 3,
      entrega: { status: "aguardando_combinado" },
    },
    {
      id: "part-2",
      nome: "Fernanda Alves",
      papelLabel: "Mentora DPP",
      trilha: "mentor_com_dupla",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      pontosConsolidados: 110,
      pontosAConsolidar: 15,
      tetoPontos: TETOS_CALCULADOS.mentor_com_dupla,
      kitPadraoGarantido: true,
      kitPadraoEm: "2026-12-02",
      kitCompletoEstado: "em_revisao",
      realizadosComRegistro: 2,
      resolvidosPorPlano: 0,
      regularizadosPorResumo: 4,
      entrega: { status: "aguardando_combinado" },
    },
    {
      id: "part-3",
      nome: "Sofia Ribeiro",
      papelLabel: "Especialista",
      trilha: "especialista",
      turmaNome: "Turma 2",
      turmaSigla: "T2",
      pontosConsolidados: 85,
      pontosAConsolidar: 0,
      tetoPontos: TETOS_CALCULADOS.especialista,
      kitPadraoGarantido: true,
      kitPadraoEm: "2026-12-02",
      kitCompletoEstado: "travado",
      kitCompletoEm: "2026-12-04",
      realizadosComRegistro: 5,
      resolvidosPorPlano: 0,
      regularizadosPorResumo: 0,
      entrega: {
        status: "entregue",
        dataEm: "2026-12-07",
        registradaPor: "Marina Duarte",
        observacao: "Retirada presencial na sede.",
      },
    },
    {
      id: "part-4",
      nome: "Lucas Mendes",
      papelLabel: "Mentor sem dupla",
      trilha: "mentor_sem_dupla",
      turmaNome: "Turma 2",
      turmaSigla: "T2",
      pontosConsolidados: 80,
      pontosAConsolidar: 0,
      tetoPontos: TETOS_CALCULADOS.mentor_sem_dupla,
      kitPadraoGarantido: true,
      kitPadraoEm: "2026-12-03",
      kitCompletoEstado: "travado_via_excecao",
      kitCompletoEm: "2026-12-06",
      realizadosComRegistro: 0,
      resolvidosPorPlano: 0,
      regularizadosPorResumo: 0,
      entrega: { status: "combinada", dataEm: "2026-12-18" },
      excecao: {
        concedidaPor: "Marina Duarte",
        concedidaEm: "2026-12-06",
        motivo: "Aguardando novo pareamento na Turma 2 com base concluída.",
      },
    },
    {
      id: "part-5",
      nome: "Bia Souza",
      papelLabel: "Jovem",
      trilha: "jovem",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      pontosConsolidados: 35,
      pontosAConsolidar: 10,
      tetoPontos: TETOS_CALCULADOS.jovem_com_avaliacao,
      kitPadraoGarantido: false,
      kitCompletoEstado: "nao_alcancado",
      realizadosComRegistro: 4,
      resolvidosPorPlano: 0,
      regularizadosPorResumo: 0,
      entrega: { status: "nao_aplicavel" },
    },
    {
      id: "part-6",
      nome: "Carlos Menezes",
      papelLabel: "Mentor DPP",
      trilha: "mentor_com_dupla",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      pontosConsolidados: 130,
      pontosAConsolidar: 0,
      tetoPontos: TETOS_CALCULADOS.mentor_com_dupla,
      kitPadraoGarantido: true,
      kitPadraoEm: "2026-12-02",
      kitCompletoEstado: "revisao_pos_trava",
      kitCompletoEm: "2026-12-05",
      realizadosComRegistro: 3,
      resolvidosPorPlano: 1,
      regularizadosPorResumo: 0,
      entrega: { status: "bloqueada_revisao" },
    },
  ],
  revisoes: [
    {
      id: "rev-contest-1",
      participanteId: "part-2",
      participanteNome: "Fernanda Alves",
      duplaRotulo: "Fernanda e Dandara",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      numerosCobertos: [2, 3, 4, 5],
      quantidadeDeclarada: 4,
      resumoCurto: "Retomamos conversas por mensagem sobre rotina escolar e metas de dezembro.",
      combinadoRetomada: "Encontro 6 agendado para quinta às 19h.",
      enviadaEm: "2026-12-07T10:00:00-03:00",
      prazo72hEm: "2026-12-10T10:00:00-03:00",
      requisitosKitCumpridos: true,
      kitJaTravado: false,
      status: "contestacao_pendente",
      contestacao: {
        abertaEm: "2026-12-08T09:15:00-03:00",
        autoraNome: "Marina Duarte",
        motivo: "Confirmar em conversa 1:1 se o passo 5 ocorreu com a dupla.",
        desfecho: "pendente",
      },
    },
    {
      id: "rev-janela-1",
      participanteId: "part-1",
      participanteNome: "Ricardo Tavares",
      duplaRotulo: "Ricardo e Matheus",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      numerosCobertos: [2, 3, 4],
      quantidadeDeclarada: 2,
      resumoCurto: "Alinhamos prioridades de estudo e pendências da Roda da Vida em duas chamadas curtas.",
      combinadoRetomada: "Registrar próximo encontro regular em 10/12.",
      enviadaEm: "2026-12-06T01:00:00-03:00",
      prazo72hEm: "2026-12-09T01:00:00-03:00",
      requisitosKitCumpridos: true,
      kitJaTravado: false,
      status: "em_janela_sem_contestacao",
    },
    {
      id: "rev-janela-2",
      participanteId: "part-7",
      participanteNome: "Paulo Serra",
      duplaRotulo: "Paulo e Caio",
      turmaNome: "Turma 2",
      turmaSigla: "T2",
      numerosCobertos: [1, 2],
      quantidadeDeclarada: 1,
      resumoCurto: "Conversa inicial de apresentação feita fora da agenda oficial.",
      combinadoRetomada: "Confirmar horário fixo semanal com a dupla.",
      enviadaEm: "2026-12-07T20:00:00-03:00",
      prazo72hEm: "2026-12-10T20:00:00-03:00",
      requisitosKitCumpridos: false,
      kitJaTravado: false,
      status: "em_janela_sem_contestacao",
    },
    {
      id: "rev-pos-trava-1",
      participanteId: "part-6",
      participanteNome: "Carlos Menezes",
      duplaRotulo: "Carlos e Henrique",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      numerosCobertos: [2, 3],
      quantidadeDeclarada: 2,
      resumoCurto: "Resumo enviado no início da campanha, posteriormente revisado com a dupla.",
      combinadoRetomada: "Seguir com plano de retomada acompanhado pela coordenação.",
      enviadaEm: "2026-12-02T09:00:00-03:00",
      prazo72hEm: "2026-12-05T09:00:00-03:00",
      requisitosKitCumpridos: true,
      kitJaTravado: true,
      status: "anulada_procedente",
      anulacao: {
        anuladaEm: "2026-12-06T14:00:00-03:00",
        autoraNome: "Marina Duarte",
        motivo: "Dupla confirmou em acompanhamento que os passos serão refeitos em plano.",
        posTrava: true,
      },
    },
  ],
  sinaisCuidado: [
    {
      id: "sinal-1",
      participanteNome: "Fernanda Alves",
      duplaRotulo: "Fernanda e Dandara",
      turmaNome: "Turma 1",
      turmaSigla: "T1",
      categoria: "volume_alto",
      descricao: "4 passos regularizados em um único resumo na Turma 1.",
      sugestaoConversa: "Apoiar em conversa 1:1 a retomada da cadência semanal e checar barreiras de horário.",
      registradoEm: "2026-12-07",
    },
    {
      id: "sinal-2",
      participanteNome: "Paulo Serra",
      duplaRotulo: "Paulo e Caio",
      turmaNome: "Turma 2",
      turmaSigla: "T2",
      categoria: "sem_registro_pos_d0",
      descricao: "Regularização enviada, ainda sem encontro realizado registrado após 01/12.",
      sugestaoConversa: "Combinar apoio para o próximo encontro entrar no registro normal.",
      registradoEm: "2026-12-07",
    },
  ],
};
