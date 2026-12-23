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
import {
  contadoresAnexosZerados,
  mesclarNotasComAnexos,
  somarContadores,
  type AnexosDaDupla,
  type ContadoresAnexos,
} from "./retrospectiva-anexos-ia";
import {
  contadoresResumoIAZerados,
  somarMotivoResumoIA,
  type ContadoresResumoIA,
  type NotasDaDupla,
} from "./retrospectiva-notas-ia";
import type { IaConfig } from "./ia/config";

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

/** Anexos (PDF) do mentor, carregados sob a sessão dele só quando a flag
 *  dos anexos está ligada. O texto extraído fica neste passo: o par
 *  recebe só o resumo validado, com o documento mesclado nas notas. */
export type CarregadorAnexosPessoa = (
  pessoa: PessoaElegivelLote,
) => Promise<readonly AnexosDaDupla[] | null>;

/** Config viva da IA (mesmo loader da Liza), injetada pelo caller de fora:
 *  o lote não tem client — quem monta as deps reais já carrega com o
 *  admin dele. Carregada uma vez por lote, nunca por dupla. */
export type CarregadorIaConfig = () => Promise<IaConfig>;

/** Passo assíncrono dos resumos das notas do mentor, com o documento de
 *  anexo mesclado por encontro (desenho A): uma chamada por dupla, um
 *  validador só. Desligado por padrão; o módulo do provider só carrega
 *  fora do ensaio. Falha de uma pessoa nunca derruba o lote: o par
 *  segue sem resumo.
 *
 *  Ensaio (dry-run, `persistir: false`): baixa e extrai pelos mesmos
 *  carregadores, soma os contadores de seleção dos anexos em
 *  `contadoresAnexos` (sem id, nome ou texto) e NÃO chama o modelo —
 *  nem para as notas. Os pares voltam intactos. */
async function comResumoDasNotas(
  pares: readonly RetroDryRunPar[],
  carregarNotas: CarregadorNotasPessoa | undefined,
  carregarAnexos: CarregadorAnexosPessoa | undefined,
  opcoes: {
    persistir: boolean;
    contadoresAnexos: ContadoresAnexos;
    contadoresResumoIA: ContadoresResumoIA;
    carregarIaConfig?: CarregadorIaConfig;
  },
): Promise<readonly RetroDryRunPar[]> {
  const notasOn = process.env.RETROSPECTIVA_NOTAS_IA === "1";
  const anexosOn = process.env.RETROSPECTIVA_ANEXOS_IA === "1";
  if (!notasOn && !anexosOn) return pares;

  if (!opcoes.persistir) {
    if (!anexosOn || !carregarAnexos) return pares;
    for (const par of pares) {
      if (par.papel !== "mentor" || !par.carga) continue;
      const anexos = await carregarAnexos({ pessoaId: par.pessoaId, papel: par.papel })
        .catch(() => null);
      if (anexos?.length) {
        somarContadores(
          opcoes.contadoresAnexos,
          mesclarNotasComAnexos([], anexos).contadores,
        );
      }
    }
    return pares;
  }

  if (!carregarNotas && !carregarAnexos) return pares;
  const { gerarResumosDasNotas } = await import("./retrospectiva-notas-ia-server");
  // Config do tier forte uma vez por lote, nunca por dupla; sem loader ou
  // falhando, o resumo segue no comportamento atual (sem modelo/fallbacks).
  let cfgPromise: Promise<IaConfig | null> | null = null;
  const obterCfg = (): Promise<IaConfig | null> => {
    if (!opcoes.carregarIaConfig) return Promise.resolve(null);
    cfgPromise ??= opcoes.carregarIaConfig().catch(() => null);
    return cfgPromise;
  };
  const saida: RetroDryRunPar[] = [];
  for (const par of pares) {
    if (par.papel !== "mentor" || !par.carga) {
      saida.push(par);
      continue;
    }
    const carga = par.carga;
    const pessoa = { pessoaId: par.pessoaId, papel: par.papel };
    const antesResumo = { ...opcoes.contadoresResumoIA };
    const logarMotivosDaPessoa = () => {
      const delta: Partial<ContadoresResumoIA> = {};
      for (const motivo of Object.keys(opcoes.contadoresResumoIA) as (
        keyof ContadoresResumoIA
      )[]) {
        const diff =
          opcoes.contadoresResumoIA[motivo] - antesResumo[motivo];
        if (diff > 0) delta[motivo] = diff;
      }
      if (Object.keys(delta).length) {
        console.info(`retro-resumo-ia: ${JSON.stringify(delta)}`);
      }
    };
    const notas = notasOn && carregarNotas
      ? await carregarNotas(pessoa).catch(() => null)
      : null;
    const anexos = anexosOn && carregarAnexos
      ? await carregarAnexos(pessoa).catch(() => null)
      : null;
    if (!notas?.length && !anexos?.length) {
      somarMotivoResumoIA(opcoes.contadoresResumoIA, "sem_notas");
      logarMotivosDaPessoa();
      saida.push(par);
      continue;
    }
    const mescladas = mesclarNotasComAnexos(notas ?? [], anexos ?? []);
    somarContadores(opcoes.contadoresAnexos, mescladas.contadores);
    let resumos: Awaited<ReturnType<typeof gerarResumosDasNotas>> = null;
    try {
      resumos = await gerarResumosDasNotas(carga, mescladas.notas, {
        anexos: anexosOn,
        contadoresResumoIA: opcoes.contadoresResumoIA,
        cfg: await obterCfg(),
      });
    } catch {
      somarMotivoResumoIA(opcoes.contadoresResumoIA, "excecao");
    }
    logarMotivosDaPessoa();
    saida.push(resumos ? { ...par, registrosResumidos: resumos } : par);
  }
  return saida;
}


export interface ResultadoLoteRetrospectiva {
  modo: "dry-run" | "persistido";
  total: number;
  dryRun: RetroDryRunResultado[];
  /** null em dry-run: nada foi registrado, por construção. */
  persistencia: ResultadoPersistencia[] | null;
  /** Soma dos contadores de seleção dos anexos (sem id, nome ou texto).
   *  No ensaio é o produto dele; no persistido, o rastro do que entrou. */
  contadoresAnexos: ContadoresAnexos;
  /** Motivos da tentativa de resumo de IA por dupla (sem id, nome ou
   *  texto). Zero no ensaio: lá o modelo nunca é chamado. */
  contadoresResumoIA: ContadoresResumoIA;
}

/** Executa o lote. Dry-run é o comportamento padrão: monta todos os
 *  rascunhos em memória, NÃO chama o registrar e NÃO chama o modelo
 *  para notas/anexos (ensaio: só baixa, extrai e devolve contadores).
 *  Persistir exige `persistir: true` mais o registrar real — a segunda
 *  execução com as mesmas fontes é no-op pela hash (idempotente, sem
 *  versão nova). */
export async function executarLoteRetrospectiva(
  pares: readonly RetroDryRunPar[],
  opcoes: {
    persistir?: boolean;
    registrar?: RegistrarGeracao;
    geradoEm?: string;
    carregarNotas?: CarregadorNotasPessoa;
    carregarAnexos?: CarregadorAnexosPessoa;
    carregarIaConfig?: CarregadorIaConfig;
  } = {},
): Promise<ResultadoLoteRetrospectiva> {
  const contadoresAnexos = contadoresAnexosZerados();
  const contadoresResumoIA = contadoresResumoIAZerados();
  const paresComCopy = await comResumoDasNotas(
    await comApelidoDoModelo(pares),
    opcoes.carregarNotas,
    opcoes.carregarAnexos,
    {
      persistir: opcoes.persistir === true,
      contadoresAnexos,
      contadoresResumoIA,
      carregarIaConfig: opcoes.carregarIaConfig,
    },
  );
  const dryRun = executarDryRunRetro(paresComCopy, { geradoEm: opcoes.geradoEm });
  if (!opcoes.persistir) {
    return {
      modo: "dry-run",
      total: pares.length,
      dryRun,
      persistencia: null,
      contadoresAnexos,
      contadoresResumoIA,
    };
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
  return { modo: "persistido", total: pares.length, dryRun, persistencia, contadoresAnexos, contadoresResumoIA };
}
