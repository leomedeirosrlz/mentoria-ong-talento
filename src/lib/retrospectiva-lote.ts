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
  } = {},
): Promise<ResultadoLoteRetrospectiva> {
  const paresComCopy = await comApelidoDoModelo(pares);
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
