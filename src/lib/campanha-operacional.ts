// View-model puro do painel operacional da 031. O acesso e as transições
// reais continuam nas views/RPCs; aqui só organizamos o que a tela mostra.


/** Entrada da ficha para o wizard de regularização em massa. A autorização
 *  efetiva continua na RPC/banco; aqui só espelhamos o recorte de superfície
 *  para não anunciar um caminho que o papel não pode abrir. */
export function hrefAnistiaNaFicha(input: {
  duplaId: string;
  papel: "mentor_da_dupla" | "coordenacao" | "outro";
  quantidadeElegiveis: number | null | undefined;
}): string | null {
  if (input.papel === "outro") return null;
  if ((input.quantidadeElegiveis ?? 0) <= 0) return null;
  return `/campanha/anistia/${input.duplaId}`;
}

export type CampanhaResumoOperacional = {
  id: string;
  inicio: string;
  fim: string;
  ativa: boolean;
  d0Em: string | null;
  entregaLiberadaEm: string | null;
};

export type ParticipanteOperacionalVM = {
  profileId: string;
  nome: string;
  trilha: string;
  s0: number;
  pontos: number;
  kitPadraoEm: string | null;
  kitCompletoEm: string | null;
  kitCompletoVia: string | null;
  pendenteDesde: string | null;
  contestadoEm: string | null;
  contestadoPorId: string | null;
  contestadoMotivo: string | null;
  contestacaoDesfecho: string | null;
  desfechoEm: string | null;
  desfechoPorId: string | null;
  desfechoMotivo: string | null;
  excecaoMotivo: string | null;
  kitPrevisto: string | null;
  entregaStatus: string;
  kitEntregue: string | null;
  entregueEm: string | null;
  entregaObs: string | null;
  rebaixadoEm: string | null;
};

/** Recorte de um participante da dupla regularizada (mentor ou jovem) com o
 *  estado da contestação dele. A contestação é por participante: a janela de
 *  72h abre para os dois lados da dupla e a RPC decide por profile_id. */
export type ParticipanteRegularizacaoVM = {
  profileId: string;
  nome: string;
  papel: "mentor" | "jovem";
  emCampanha: boolean;
  pendenteDesde: string | null;
  kitCompletoEm: string | null;
  contestadoEm: string | null;
  contestadoPorNome: string | null;
  contestadoMotivo: string | null;
  contestacaoDesfecho: string | null;
  desfechoEm: string | null;
  desfechoPorNome: string | null;
  desfechoMotivo: string | null;
};

export type RegularizacaoOperacionalVM = {
  id: string;
  participanteId: string;
  participanteNome: string;
  duplaId: string;
  duplaRotulo: string;
  numeros: number[];
  criadoEm: string;
  anuladaEm: string | null;
  resumo: string | null;
  combinado: string | null;
  prazo72hEm: string;
  participantesDupla: ParticipanteRegularizacaoVM[];
};

export type OpcaoRematchVM = {
  regularizacaoId: string;
  duplaOrigemId: string;
  duplaOrigemRotulo: string;
  duplaSucessoraId: string;
  duplaSucessoraRotulo: string;
  numeros: number[];
};

/** Linha da view `campanha_rematch_coberturas_coordenacao` (contrato
 *  combinado na revisão C4, já criada na migration 0252). Durante a janela de
 *  deploy ela pode ainda não ter sido aplicada no ambiente, então a página
 *  trata a leitura ausente como feature indisponível em vez de fingir dado. */
export type CoberturaRematchLinha = {
  id: string;
  campanha_id: string;
  origem_anistia_id: string;
  dupla_origem_id: string;
  dupla_id: string;
  numero: number;
  motivo: string;
  aprovado_por: string;
  aprovado_em: string;
  revogado_em: string | null;
  revogado_por: string | null;
  revogado_motivo: string | null;
};

/** Grupo operacional de revogação: a aprovação insere uma linha por número
 *  com o mesmo timestamp/motivo, então o lote é identificado por origem,
 *  dupla e instante. A revogação chama a RPC auditada uma vez por linha. */
export type CoberturaRematchGrupoVM = {
  chave: string;
  coberturaIds: string[];
  origemAnistiaId: string;
  duplaOrigemRotulo: string;
  duplaSucessoraId: string;
  duplaSucessoraRotulo: string;
  numeros: number[];
  motivo: string;
  aprovadoPorNome: string;
  aprovadoEm: string;
};

export function agruparCoberturasVivas(
  linhas: CoberturaRematchLinha[],
  rotuloDupla: (id: string) => string,
  nomePerfil: (id: string) => string,
): CoberturaRematchGrupoVM[] {
  const grupos = new Map<string, CoberturaRematchGrupoVM>();
  for (const l of linhas.filter((x) => x.revogado_em == null)) {
    const chave = `${l.origem_anistia_id}:${l.dupla_id}:${l.aprovado_em}`;
    const g = grupos.get(chave) ?? {
      chave,
      coberturaIds: [],
      origemAnistiaId: l.origem_anistia_id,
      duplaOrigemRotulo: rotuloDupla(l.dupla_origem_id),
      duplaSucessoraId: l.dupla_id,
      duplaSucessoraRotulo: rotuloDupla(l.dupla_id),
      numeros: [],
      motivo: l.motivo,
      aprovadoPorNome: nomePerfil(l.aprovado_por),
      aprovadoEm: l.aprovado_em,
    };
    g.coberturaIds.push(l.id);
    g.numeros.push(Number(l.numero));
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, numeros: g.numeros.sort((a, b) => a - b) }))
    .sort((a, b) => b.aprovadoEm.localeCompare(a.aprovadoEm));
}

export type PainelOperacionalVM = {
  campanha: CampanhaResumoOperacional;
  campanhas: CampanhaResumoOperacional[];
  participantes: ParticipanteOperacionalVM[];
  regularizacoes: RegularizacaoOperacionalVM[];
  rematches: OpcaoRematchVM[];
  coberturas: CoberturaRematchGrupoVM[];
  coberturasDisponiveis: boolean;
  previaContagens: { padrao: number; completo: number; total: number };
};

export function adicionar72h(iso: string): string {
  return new Date(new Date(iso).getTime() + 72 * 60 * 60 * 1000).toISOString();
}

export function contestacaoPendente(p: Pick<ParticipanteOperacionalVM, "contestadoEm" | "contestacaoDesfecho">): boolean {
  return p.contestadoEm != null && p.contestacaoDesfecho == null;
}

export type AcoesEntregaVM = {
  registrar: boolean;
  desbloquear: boolean;
  registrarAjuste: boolean;
  encerrarAjuste: boolean;
  rebaixar: boolean;
  reverterRebaixamento: boolean;
};

/** Habilitação visual mínima. A RPC segue sendo a autoridade e pode negar. */
export function acoesEntregaDisponiveis(input: {
  entregaLiberada: boolean;
  participante: Pick<ParticipanteOperacionalVM,
    "kitPrevisto" | "entregaStatus" | "kitCompletoEm" | "rebaixadoEm"
  >;
}): AcoesEntregaVM {
  const p = input.participante;
  return {
    registrar: input.entregaLiberada && p.entregaStatus === "pendente" && p.kitPrevisto != null,
    desbloquear: p.entregaStatus === "bloqueada",
    registrarAjuste: p.entregaStatus === "entregue",
    encerrarAjuste: p.entregaStatus === "ajuste_operacional",
    rebaixar: p.kitCompletoEm != null && p.rebaixadoEm == null,
    reverterRebaixamento: p.rebaixadoEm != null,
  };
}

export function rotuloStatusEntrega(status: string): string {
  return {
    pendente: "Pendente",
    entregue: "Entregue",
    bloqueada: "Bloqueada",
    ajuste_operacional: "Em ajuste operacional",
  }[status] ?? status;
}

export function rotuloKit(kit: string | null): string {
  if (kit === "completo") return "Kit completo";
  if (kit === "padrao") return "Kit padrão";
  return "Sem kit elegível";
}

export function estadoConquista(p: Pick<ParticipanteOperacionalVM,
  "kitCompletoEm" | "kitCompletoVia" | "kitPadraoEm" | "contestadoEm" | "contestacaoDesfecho" | "pendenteDesde"
>): string {
  if (contestacaoPendente(p)) return "Em revisão";
  if (p.kitCompletoEm) return p.kitCompletoVia === "excecao" ? "Completo por exceção" : "Completo garantido";
  if (p.pendenteDesde) return "Em espera de 72h";
  if (p.kitPadraoEm) return "Padrão garantido";
  return "Sem trava";
}

/** Janela de contestação de 72h contada da âncora (`pendente_desde`), igual
 *  à regra da RPC. `agora` entra explícito para o painel não depender de
 *  relógio em teste. */
export function janelaContestacaoAberta(pendenteDesde: string | null, agora: Date): boolean {
  if (!pendenteDesde) return false;
  const limite = new Date(pendenteDesde).getTime() + 72 * 60 * 60 * 1000;
  return agora.getTime() < limite;
}

export type EstadoRevisaoRegularizacao = "pendente" | "resolvida" | "sem_contestacao";

/** Agrupamento visual da fila de revisão: contestação pendente de qualquer
 *  participante da dupla manda a regularização para o topo operacional. */
export function estadoRevisaoRegularizacao(
  r: Pick<RegularizacaoOperacionalVM, "participantesDupla">,
): EstadoRevisaoRegularizacao {
  const ps = r.participantesDupla;
  if (ps.some((p) => p.contestadoEm != null && p.contestacaoDesfecho == null)) return "pendente";
  if (ps.some((p) => p.contestadoEm != null)) return "resolvida";
  return "sem_contestacao";
}

export function rotuloDesfechoContestacao(desfecho: string | null): string {
  if (desfecho === "rejeitada") return "Rejeitada (conquista mantida)";
  if (desfecho === "procedente") return "Procedente (kit negado)";
  return "Sem desfecho";
}

export function rotuloPapelParticipante(papel: "mentor" | "jovem"): string {
  return papel === "mentor" ? "Mentor(a)" : "Jovem";
}
