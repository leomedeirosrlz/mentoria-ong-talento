// View-model puro do painel operacional da 031. O acesso e as transições
// reais continuam nas views/RPCs; aqui só organizamos o que a tela mostra.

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
  contestacaoDesfecho: string | null;
  excecaoMotivo: string | null;
  kitPrevisto: string | null;
  entregaStatus: string;
  kitEntregue: string | null;
  entregueEm: string | null;
  entregaObs: string | null;
  rebaixadoEm: string | null;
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
};

export type OpcaoRematchVM = {
  regularizacaoId: string;
  duplaOrigemId: string;
  duplaOrigemRotulo: string;
  duplaSucessoraId: string;
  duplaSucessoraRotulo: string;
  numeros: number[];
};

export type PainelOperacionalVM = {
  campanha: CampanhaResumoOperacional;
  campanhas: CampanhaResumoOperacional[];
  participantes: ParticipanteOperacionalVM[];
  regularizacoes: RegularizacaoOperacionalVM[];
  rematches: OpcaoRematchVM[];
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
