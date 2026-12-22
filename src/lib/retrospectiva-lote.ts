// Lote F16 da retrospectiva agregada: monta o universo de leitores
// elegíveis, roda o dry-run puro de todos e — só com persistência
// pedida explicitamente — registra os rascunhos na fila de revisão.
//
// O carregamento da carga de cada pessoa é injetado pelo caller: os
// loaders existentes (carregarRetroJovem/Mentor) leem com a sessão do
// próprio leitor via RLS, então um job batch precisa da sessão de cada
// pessoa — esse é o limite declarado do entrypoint em scripts/ nesta
// fatia (ver scripts/retrospectiva-lote.mjs). Quem não é elegível vem
// com carga null do loader (o gate por pessoa já mora na composição):
// vira erro isolado auditável no dry-run, nunca derruba o lote.
//
// Idempotência: a persistência delega ao núcleo (persistirRascunhos…),
// que monta edicao_key/fontes_hash por edição e chama o registrar —
// mesma hash na versão viva = no-op no banco (versaoCriada false).

import {
  executarDryRunRetro,
  type RetroDryRunPar,
  type RetroDryRunResultado,
} from "./retrospectiva-dry-run";
import {
  persistirRascunhosComRegistrar,
  type RegistrarGeracao,
  type ResultadoPersistencia,
} from "./retrospectiva-geracoes-core";
import type { PapelRetro } from "./retrospectiva-momentos";
import type { RetroCarga } from "./retrospectiva-carga";
import type { AnexosDaDupla } from "./retrospectiva-anexos-ia";
import type { NotasDaDupla } from "./retrospectiva-notas-ia";

export interface PessoaElegivelLote {
  pessoaId: string;
  papel: PapelRetro;
}

export type CarregadorCargaPessoa = (
  pessoa: PessoaElegivelLote,
) => Promise<RetroCarga | null>;

/** Monta os pares do lote na ordem do universo: loader que lança vira
 *  carga null (o dry-run registra `carga_ausente` isolado), loader que
 *  devolve null é leitor sem carga elegível — os dois não derrubam o
 *  lote e ficam auditáveis no resultado. */
export async function montarParesDoUniverso(
  pessoas: readonly PessoaElegivelLote[],
  carregar: CarregadorCargaPessoa,
): Promise<RetroDryRunPar[]> {
  const pares: RetroDryRunPar[] = [];
  for (const pessoa of pessoas) {
    let carga: RetroCarga | null = null;
    try {
      carga = await carregar(pessoa);
    } catch {
      carga = null;
    }
    pares.push({ pessoaId: pessoa.pessoaId, papel: pessoa.papel, carga });
  }
  return pares;
}

/** Passo assíncrono do apelido por modelo, antes de montar os rascunhos.
 *  Desligado por padrão; o módulo (e o provider) só carregam com a flag.
 *  Falha de uma pessoa nunca derruba o lote: o par segue só com regra. */
async function comApelidoDoModelo(
  pares: readonly RetroDryRunPar[],
): Promise<readonly RetroDryRunPar[]> {
  if (process.env.RETROSPECTIVA_APELIDO_IA !== "1") return pares;
  const { gerarRawApelidosDaCarga } = await import("./retrospectiva-apelido-ia");
  const saida: RetroDryRunPar[] = [];
  for (const par of pares) {
    const copyRaw = par.carga
      ? await gerarRawApelidosDaCarga(par.carga).catch(() => null)
      : null;
    saida.push(copyRaw ? { ...par, copyRaw } : par);
  }
  return saida;
}

/** Notas internas do mentor, carregadas sob a sessão dele só quando a flag
 *  das notas está ligada. Ficam neste passo: o par recebe só o resumo. */
export type CarregadorNotasPessoa = (
  pessoa: PessoaElegivelLote,
) => Promise<readonly NotasDaDupla[] | null>;

/** Passo assíncrono dos resumos das notas do mentor. Desligado por padrão;
 *  o módulo (e o provider) só carregam com a flag. Falha de uma pessoa
 *  nunca derruba o lote: o par segue sem resumo. */
async function comResumoDasNotas(
  pares: readonly RetroDryRunPar[],
  carregarNotas?: CarregadorNotasPessoa,
): Promise<readonly RetroDryRunPar[]> {
  if (process.env.RETROSPECTIVA_NOTAS_IA !== "1" || !carregarNotas) return pares;
  const { gerarResumosDasNotas } = await import("./retrospectiva-notas-ia-server");
  const saida: RetroDryRunPar[] = [];
  for (const par of pares) {
    if (par.papel !== "mentor" || !par.carga) {
      saida.push(par);
      continue;
    }
    const carga = par.carga;
    const resumos = await carregarNotas({ pessoaId: par.pessoaId, papel: par.papel })
      .then((notas) => (notas?.length ? gerarResumosDasNotas(carga, notas) : null))
      .catch(() => null);
    saida.push(resumos ? { ...par, registrosResumidos: resumos } : par);
  }
  return saida;
}

/** Anexos (PDF) do mentor, carregados sob a sessão dele só quando a flag
 *  dos anexos está ligada. O texto extraído fica neste passo: o par
 *  recebe só o resumo validado. */
export type CarregadorAnexosPessoa = (
  pessoa: PessoaElegivelLote,
) => Promise<readonly AnexosDaDupla[] | null>;

/** Passo assíncrono dos resumos "como foi o ano" dos anexos do mentor.
 *  Desligado por padrão (RETROSPECTIVA_ANEXOS_IA); roda depois das notas
 *  e vence a tela de registros da dupla quando os dois rendem. Falha de
 *  uma pessoa nunca derruba o lote: o par segue sem resumo de anexo. */
async function comResumoDosAnexos(
  pares: readonly RetroDryRunPar[],
  carregarAnexos?: CarregadorAnexosPessoa,
): Promise<readonly RetroDryRunPar[]> {
  if (process.env.RETROSPECTIVA_ANEXOS_IA !== "1" || !carregarAnexos) return pares;
  const { gerarResumosDosAnexos } = await import("./retrospectiva-anexos-ia-server");
  const saida: RetroDryRunPar[] = [];
  for (const par of pares) {
    if (par.papel !== "mentor" || !par.carga) {
      saida.push(par);
      continue;
    }
    const carga = par.carga;
    const resumos = await carregarAnexos({ pessoaId: par.pessoaId, papel: par.papel })
      .then((anexos) => (anexos?.length ? gerarResumosDosAnexos(carga, anexos) : null))
      .catch(() => null);
    saida.push(resumos ? { ...par, anexosResumidos: resumos } : par);
  }
  return saida;
}

export interface ResultadoLoteRetrospectiva {
  modo: "dry-run" | "persistido";
  total: number;
  dryRun: RetroDryRunResultado[];
  /** null em dry-run: nada foi registrado, por construção. */
  persistencia: ResultadoPersistencia[] | null;
}

/** Executa o lote. Dry-run é o comportamento padrão: monta todos os
 *  rascunhos em memória e NÃO chama o registrar. Persistir exige
 *  `persistir: true` mais o registrar real — a segunda execução com as
 *  mesmas fontes é no-op pela hash (idempotente, sem versão nova). */
export async function executarLoteRetrospectiva(
  pares: readonly RetroDryRunPar[],
  opcoes: {
    persistir?: boolean;
    registrar?: RegistrarGeracao;
    geradoEm?: string;
    carregarNotas?: CarregadorNotasPessoa;
    carregarAnexos?: CarregadorAnexosPessoa;
  } = {},
): Promise<ResultadoLoteRetrospectiva> {
  const paresComCopy = await comResumoDosAnexos(
    await comResumoDasNotas(await comApelidoDoModelo(pares), opcoes.carregarNotas),
    opcoes.carregarAnexos,
  );
  const dryRun = executarDryRunRetro(paresComCopy, { geradoEm: opcoes.geradoEm });
  if (!opcoes.persistir) {
    return { modo: "dry-run", total: pares.length, dryRun, persistencia: null };
  }
  if (!opcoes.registrar) {
    throw new Error(
      "persistir exige registrar — sem ele o lote não escreve nada (use dry-run).",
    );
  }
  const persistencia = await persistirRascunhosComRegistrar(
    paresComCopy,
    opcoes.registrar,
    { geradoEm: opcoes.geradoEm },
  );
  return { modo: "persistido", total: pares.length, dryRun, persistencia };
}
